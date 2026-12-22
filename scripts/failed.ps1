# Окно сервера свёрнуто, поэтому о неудачном запуске говорим отдельным окном. Язык здесь ещё неизвестен, поэтому на трёх сразу.
Add-Type -AssemblyName System.Windows.Forms
$text = "Курс не запустился. Причина написана в свёрнутом окне «Chinese course» на панели задач.`n`nKurs açılmadı. Səbəbi tapşırıqlar panelindəki yığılmış «Chinese course» pəncərəsində yazılıb.`n`nThe course didn't start. The reason is in the minimized «Chinese course» window on the taskbar."
[void][Windows.Forms.MessageBox]::Show($text, 'Китайский / Çin dili / Chinese', 'OK', 'Error')
