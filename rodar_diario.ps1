# Execucao diaria local do video-diario-ia (chamada pelo Agendador de Tarefas do Windows).
# - Roda no maximo 1 vez por dia (marca em saida\_agendado_ultimo.txt).
# - Espera ate 60 min pela internet antes de comecar.
# - Atualiza o codigo (git pull) e dispara a rotina no GitHub (o video e feito e publicado la).
# Agendar/desagendar: agendar_local.ps1 (ou: agendar_local.ps1 -Remover)
# -Cedo (tarefa das 00:00): so dispara se o episodio do dia for pesado e aprovado (videobot.pauta --cedo);
#  senao sai sem marcar o dia, e o horario normal (02:00) segue valendo.
param([switch]$Cedo)
$ErrorActionPreference = "Continue"
$raiz = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $raiz
$saida = Join-Path $raiz "saida"
New-Item -ItemType Directory -Force $saida | Out-Null
$log = Join-Path $saida "_agendado.log"
$marca = Join-Path $saida "_agendado_ultimo.txt"
$hoje = (Get-Date).ToString("yyyy-MM-dd")
function Log($m) { "[{0}] {1}" -f (Get-Date).ToString("yyyy-MM-dd HH:mm:ss"), $m | Out-File -Append -Encoding utf8 $log }

# 10/12: a cada gatilho, baixa os episodios prontos da fila do GitHub (video, capa e legenda do Instagram) para
# Videos\Redes na Pratica\#NN - titulo (o que ja esta la nao baixa de novo)
try {
    $env:PYTHONIOENCODING = "utf-8"
    $baixados = & (Join-Path $raiz ".venv\Scripts\python.exe") -m videobot.baixar_fila 2>&1 | Out-String
    if ($baixados.Trim()) { Log ("fila: " + $baixados.Trim()) }
} catch { Log "fila: nao consegui baixar ($($_.Exception.Message))" }

# 11/12: renova os tokens do Instagram (60 dias) e do TikTok e grava nos Secrets do GitHub e no setx; o GitHub posta
# as 18h com eles (postar-social.yml). Uma vez por dia basta; o log mostra so o resultado, nunca o token.
try {
    $renov = & (Join-Path $raiz ".venv\Scripts\python.exe") -m videobot.postar_social --renovar 2>&1 | Out-String
    if ($renov.Trim()) { Log ("tokens: " + $renov.Trim()) }
} catch { Log "tokens: nao consegui renovar ($($_.Exception.Message))" }

if ((Test-Path $marca) -and ((Get-Content $marca -Raw).Trim() -eq $hoje)) { exit 0 }

# trava contra duas execucoes ao mesmo tempo (ex.: horario + logon)
$trava = Join-Path $saida "_agendado.lock"
# 01/12: ao acordar, as tarefas das 00:00 e das 02:00 rodam juntas; a das 02:00 saia calada por causa da trava.
# Agora o horario normal espera ate 30 min a outra terminar (e loga), em vez de desistir.
$espera = 0
while ((Test-Path $trava) -and (((Get-Date) - (Get-Item $trava).LastWriteTime).TotalHours -lt 5)) {
    if ($Cedo -or $espera -ge 30) { Log ("trava ocupada por outra execucao; saio" + $(if ($Cedo) { " (00h)" } else { "" })); exit 0 }
    Start-Sleep -Seconds 60; $espera++
}
if ((Test-Path $marca) -and ((Get-Content $marca -Raw).Trim() -eq $hoje)) { exit 0 }
Set-Content $trava $PID

try {
    $online = $false
    for ($i = 0; $i -lt 60; $i++) {
        try {
            Invoke-WebRequest -UseBasicParsing -TimeoutSec 15 -Uri "https://api.github.com" | Out-Null
            $online = $true; break
        } catch { Start-Sleep -Seconds 60 }
    }
    if (-not $online) { Log "sem internet por 60 min; tento de novo no proximo gatilho"; exit 1 }

    Log ("inicio" + $(if ($Cedo) { " (00h)" } else { "" }))
    $git = & git pull --ff-only 2>&1 | Out-String
    Log ("git pull: " + $git.Trim())
    if ($Cedo) {
        $py = Join-Path $raiz ".venv\Scripts\python.exe"
        $cedo = (& $py -m videobot.pauta --cedo 2>$null | Out-String).Trim()
        if ($cedo -ne "1") {
            # PC acordou depois das 02:00 (as duas tarefas atrasadas rodam juntas): segue como o horario normal
            if ((Get-Date).Hour -lt 2) { Log "00h: hoje nao e episodio pesado aprovado; fica para o horario normal"; exit 0 }
            Log "00h: nao e episodio pesado, mas ja passou das 02:00; sigo como o horario normal"
        } else { Log "00h: episodio pesado e aprovado; disparando agora" }
    }

    # o agendamento do GitHub atrasa horas: o PC dispara a rotina de la na hora certa,
    # se ainda nao houve video do dia (concluido com sucesso ou em andamento) no GitHub
    # O video e feito no GitHub (onde ele e publicado). O PC nao gera um segundo video (gastava cota e CPU
    # e nao ia para lugar nenhum): so dispara a rotina de la na hora certa, se ainda nao houve video do dia.
    try {
        $runs = & gh run list --workflow video-diario.yml --limit 40 --json displayTitle,createdAt,status,conclusion | ConvertFrom-Json
        $feitos = @($runs | Where-Object {
            -not $_.displayTitle.StartsWith("Refazer") -and
            ([DateTime]$_.createdAt).ToLocalTime().ToString("yyyy-MM-dd") -eq $hoje -and
            ($_.status -ne "completed" -or $_.conclusion -eq "success") })
        if ($feitos.Count -eq 0) {
            & gh workflow run video-diario.yml --ref main 2>&1 | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "gh workflow run falhou (codigo $LASTEXITCODE)" }
            Log "GitHub: rotina disparada"
        } else {
            Log "GitHub: ja ha video do dia ($($feitos.Count)); nao disparei"
        }
        Set-Content $marca $hoje
        Log "ok"
    } catch { Log "GitHub: nao consegui disparar ($($_.Exception.Message)); tento de novo no proximo gatilho" }
} finally {
    Remove-Item $trava -ErrorAction SilentlyContinue
}
