# Generates 10,000 unique guest IDs and 150 seat IDs for JMeter CSV Data Set Config
$outDir = Split-Path -Parent $MyInvocation.MyCommand.Path

$guestsPath = Join-Path $outDir "guests.csv"
$guests = 1..10000 | ForEach-Object { "guest-$($_.ToString('D5'))" }
[System.IO.File]::WriteAllLines($guestsPath, $guests)

$rows = @('A','B','C','D','E','F','G','H','I','J')
$seatsPath = Join-Path $outDir "seats.csv"
$seats = foreach ($r in $rows) {
    1..15 | ForEach-Object { "$r$_" }
}
[System.IO.File]::WriteAllLines($seatsPath, $seats)

Write-Host "Generated $($guests.Count) guests in $guestsPath and $($seats.Count) seats in $seatsPath"
