<?php

namespace App\Http\Controllers;

use App\Models\Company;
use Illuminate\Http\Request;

abstract class Controller
{
    protected function company(Request $request): Company
    {
        return $request->attributes->get('company') ?? $request->user()->company;
    }

    protected function perPage(Request $request): int
    {
        return min(100, max(5, (int) $request->query('per_page', 15)));
    }
}
