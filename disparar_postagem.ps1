# Tarefa do PC "video-diario-postar-social" (todo dia 10:30).
# 12/12: dispara o workflow "Postar no Instagram e TikTok" no GitHub (ele espera até as 11h e posta o Instagram);
#        o cron do GitHub atrasa e fica só de reserva (não repete post).
# 13/12: o TikTok posta daqui (espera até as 11h): ele troca o refresh token a cada uso e só o PC consegue guardar
#        o novo (setx). O script tem que ficar no repo: em AppData\Local a tarefa falhava com 0xFFFD0000.
param([switch]$Teste)
$raiz = "C:\Users\ACER\Codes\video-diario-ia"
$log = "$raiz\saida\disparo_postagem.log"
$gh = "C:\Program Files\GitHub CLI\gh.exe"
function Write-Log($msg) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm') $msg" | Add-Content -Encoding utf8 $log }

if ($Teste) {
    $saida = & $gh workflow view postar-social.yml -R 8saulo/video-diario-ia 2>&1 | Select-Object -First 1
    Write-Log "teste codigo=$LASTEXITCODE $saida"
    exit $LASTEXITCODE
}

$saida = & $gh workflow run postar-social.yml -R 8saulo/video-diario-ia 2>&1 | Select-Object -First 2
Write-Log "disparo Instagram codigo=$LASTEXITCODE $($saida -join ' | ')"

# TikTok: chaves do setx (registro), nunca no log
foreach ($n in 'TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REFRESH_TOKEN') {
    Set-Item "env:$n" ([Environment]::GetEnvironmentVariable($n, 'User'))
}
$env:POSTAR_PLATAFORMAS = 'tiktok'
$env:PYTHONIOENCODING = 'utf-8'
Set-Location $raiz
$saida = & "$raiz\.venv\Scripts\python.exe" -m videobot.postar_social 2>&1 | ForEach-Object { "$_" }
$codigo = $LASTEXITCODE
foreach ($l in $saida) { Write-Log "tiktok: $l" }
Write-Log "TikTok codigo=$codigo"
exit $codigo
