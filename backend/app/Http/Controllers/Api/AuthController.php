<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $user = User::with('company')->where('email', strtolower($data['email']))->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['email' => __('These credentials do not match our records.')]);
        }
        if (! $user->is_active) {
            throw ValidationException::withMessages(['email' => __('Your account has been disabled. Contact your administrator.')]);
        }
        if (! $user->isSuperAdmin() && $user->company && ! $user->company->isActive()) {
            throw ValidationException::withMessages(['email' => __('Your company account is :status. Please contact support.', ['status' => __($user->company->status)])]);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken($data['device_name'] ?? 'web', [$user->role->slug], now()->addDays(30))->plainTextToken;

        AuditLogger::log('auth.login', $user, null, null, $user->company_id);

        return response()->json(['token' => $token, 'user' => $this->payload($user)]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['message' => __('Logged out')]);
    }

    public function me(Request $request)
    {
        return response()->json(['user' => $this->payload($request->user()->load('company'))]);
    }

    public function updateProfile(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:30'],
            'avatar' => ['nullable', 'image', 'max:2048'],
        ]);

        if ($request->hasFile('avatar')) {
            $data['avatar_path'] = $request->file('avatar')->store('avatars', 'public');
        }
        unset($data['avatar']);
        $user->update($data);
        if ($user->employee) {
            $user->employee->update(['name' => $data['name'], 'phone' => $data['phone'] ?? $user->employee->phone]);
        }

        return response()->json(['user' => $this->payload($user->fresh('company'))]);
    }

    public function changePassword(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers()],
        ]);

        $user = $request->user();
        $user->update(['password' => $data['password']]);
        // Revoke other sessions
        $user->tokens()->where('id', '!=', $user->currentAccessToken()?->id)->delete();
        AuditLogger::log('auth.password_changed', $user, null, null, $user->company_id);

        return response()->json(['message' => __('Password updated')]);
    }

    private function payload(User $user): array
    {
        $employee = $user->isEmployee() ? $user->employee()->withoutGlobalScopes()->first() : null;

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'avatar_url' => $user->avatar_path ? asset('storage/'.$user->avatar_path) : null,
            'role' => $user->role->slug,
            'last_login_at' => $user->last_login_at,
            'company' => $user->company ? [
                'id' => $user->company->id,
                'name' => $user->company->name,
                'logo_url' => $user->company->logo_path ? asset('storage/'.$user->company->logo_path) : null,
                'currency' => $user->company->currency,
                'timezone' => $user->company->timezone,
                'status' => $user->company->status,
            ] : null,
            'employee' => $employee ? [
                'id' => $employee->id,
                'employee_code' => $employee->employee_code,
                'designation' => $employee->designation,
                'location_consent_at' => $employee->location_consent_at,
            ] : null,
        ];
    }
}
