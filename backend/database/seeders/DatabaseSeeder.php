<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(CoreSeeder::class);

        // Demo data only outside production (or when explicitly requested)
        if (! app()->isProduction() || env('SEED_DEMO_DATA', false)) {
            $this->call(DemoSeeder::class);
        }
    }
}
