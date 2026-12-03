<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

/** Nightly gzip'd mysqldump into storage/app/backups, keeping the last N days. */
class BackupDatabase extends Command
{
    protected $signature = 'backup:database {--keep=14}';

    protected $description = 'Create a compressed MySQL backup';

    public function handle(): int
    {
        $cfg = config('database.connections.'.config('database.default'));
        if (($cfg['driver'] ?? '') !== 'mysql' && ($cfg['driver'] ?? '') !== 'mariadb') {
            $this->warn('Backups are only supported for MySQL.');

            return self::SUCCESS;
        }
        $dir = storage_path('app/backups');
        File::ensureDirectoryExists($dir);
        $file = $dir.'/'.$cfg['database'].'-'.now()->format('Ymd-His').'.sql.gz';

        $cmd = sprintf('mysqldump --single-transaction --quick --no-tablespaces -h%s -P%s -u%s %s | gzip > %s',
            escapeshellarg($cfg['host']), escapeshellarg((string) $cfg['port']), escapeshellarg($cfg['username']),
            escapeshellarg($cfg['database']), escapeshellarg($file));

        $process = Process::fromShellCommandline($cmd, null, ['MYSQL_PWD' => (string) $cfg['password']], null, 600);
        $process->run();
        if (! $process->isSuccessful() || ! filesize($file)) {
            $this->error('Backup failed: '.$process->getErrorOutput());
            @unlink($file);

            return self::FAILURE;
        }

        collect(File::files($dir))->sortByDesc(fn ($f) => $f->getMTime())->slice((int) $this->option('keep'))->each(fn ($f) => File::delete($f->getPathname()));
        $this->info("Backup written: $file");

        return self::SUCCESS;
    }
}
