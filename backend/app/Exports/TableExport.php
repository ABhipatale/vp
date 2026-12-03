<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class TableExport implements FromArray, WithHeadings, ShouldAutoSize, WithStyles, WithTitle
{
    public function __construct(private array $columns, private array $rows, private string $title, private ?array $totals = null) {}

    public function array(): array
    {
        $out = array_map(fn ($row) => array_map(fn ($c) => $row[$c['key']] ?? '', $this->columns), $this->rows);
        if ($this->totals) {
            $out[] = array_map(fn ($c, $i) => $i === 0 ? 'TOTAL' : ($this->totals[$c['key']] ?? ''), $this->columns, array_keys($this->columns));
        }

        return $out;
    }

    public function headings(): array
    {
        return array_column($this->columns, 'label');
    }

    public function styles(Worksheet $sheet): array
    {
        return [1 => ['font' => ['bold' => true]]];
    }

    public function title(): string
    {
        return substr(preg_replace('/[^A-Za-z0-9 ]/', '', $this->title), 0, 31);
    }
}
