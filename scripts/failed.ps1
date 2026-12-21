# Окно сервера свёрнуто, поэтому о неудачном запуске говорим отдельным окном.
Add-Type -AssemblyName System.Windows.Forms
[void][Windows.Forms.MessageBox]::Show("Курс не запустился. Причина написана в свёрнутом окне «Chinese course» на панели задач.", 'Китайский', 'OK', 'Error')
