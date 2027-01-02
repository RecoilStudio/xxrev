# Fetches the Gemblr board and pushes it to GitHub if it changed. Run by Windows Task Scheduler.
Set-Location (Split-Path $PSScriptRoot)
Start-Transcript -Path "$env:TEMP\gemblr-update.log" | Out-Null
# read the saved key directly, in case this window was opened before it was saved
$saved = [Environment]::GetEnvironmentVariable("GEMBLR_API_KEY", "User")
if ($saved) { $env:GEMBLR_API_KEY = $saved }
git pull --rebase -q
if ($LASTEXITCODE -ne 0) { git rebase --abort; Write-Output "git pull failed"; Stop-Transcript; exit 1 }
node scripts/fetch-gemblr.mjs
if ($LASTEXITCODE -eq 0) {
  git add public/gemblr.json
  git diff --cached --quiet
  if ($LASTEXITCODE -ne 0) { git -c user.name=leaderboard-bot -c user.email=leaderboard-bot@users.noreply.github.com commit -qm "Update Gemblr leaderboard" }
  git push -q
}
Stop-Transcript
