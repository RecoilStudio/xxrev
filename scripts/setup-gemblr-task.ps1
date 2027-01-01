# Run once: does a first update, then schedules one every 10 minutes while you're signed in.
$script = Join-Path $PSScriptRoot "update-gemblr.ps1"
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script
$action = New-ScheduledTaskAction -Execute "conhost.exe" -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 10)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 4)
Register-ScheduledTask -TaskName "XXREV Gemblr leaderboard" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Output "Scheduled: every 10 minutes. Log: $env:TEMP\gemblr-update.log"
