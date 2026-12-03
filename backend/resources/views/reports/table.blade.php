<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>{{ $title }}</title>
<style>
    * { font-family: DejaVu Sans, sans-serif; }
    body { font-size: 10px; color: #0f172a; margin: 0; }
    .head { border-bottom: 2px solid #4f46e5; padding-bottom: 8px; margin-bottom: 12px; }
    .brand { color: #4f46e5; font-weight: bold; font-size: 11px; letter-spacing: .5px; }
    h1 { font-size: 16px; margin: 4px 0 2px; }
    .meta { color: #64748b; font-size: 9px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f1f5f9; text-align: left; padding: 6px 5px; font-size: 9px; text-transform: uppercase; color: #475569; border-bottom: 1px solid #cbd5e1; }
    td { padding: 5px; border-bottom: 1px solid #e2e8f0; }
    tr.total td { font-weight: bold; background: #eef2ff; border-top: 1px solid #4f46e5; }
    .num { text-align: right; }
    .footer { margin-top: 14px; color: #94a3b8; font-size: 8px; }
</style>
</head>
<body>
<div class="head">
    @if(!empty($logo))<img src="{{ $logo }}" style="height:30px;max-width:160px;margin-bottom:6px" alt="">@endif
    <div class="brand">{{ $company }}</div>
    <h1>{{ $title }}</h1>
    <div class="meta">{{ $subtitle }} &middot; Generated {{ now($timezone)->format('d M Y, h:i A') }}</div>
</div>
<table>
    <thead><tr>@foreach($columns as $c)<th class="{{ ($c['type'] ?? '') === 'number' ? 'num' : '' }}">{{ $c['label'] }}</th>@endforeach</tr></thead>
    <tbody>
    @forelse($rows as $row)
        <tr>@foreach($columns as $c)<td class="{{ ($c['type'] ?? '') === 'number' ? 'num' : '' }}">{{ is_float($row[$c['key']] ?? null) ? number_format($row[$c['key']], 2) : ($row[$c['key']] ?? '') }}</td>@endforeach</tr>
    @empty
        <tr><td colspan="{{ count($columns) }}">No records for the selected period.</td></tr>
    @endforelse
    @if($totals)
        <tr class="total">@foreach($columns as $i => $c)<td class="{{ ($c['type'] ?? '') === 'number' ? 'num' : '' }}">{{ $i === 0 ? 'TOTAL' : (isset($totals[$c['key']]) ? (is_float($totals[$c['key']]) ? number_format($totals[$c['key']], 2) : $totals[$c['key']]) : '') }}</td>@endforeach</tr>
    @endif
    </tbody>
</table>
<div class="footer">Workforce360 &middot; Confidential</div>
</body>
</html>
