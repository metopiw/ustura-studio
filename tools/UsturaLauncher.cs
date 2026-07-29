// Minimal launcher: runs ustura.bat next to this exe. No console window.
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        try
        {
            string dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            string bat = Path.Combine(dir, "ustura.bat");

            if (!File.Exists(bat))
            {
                MessageBox.Show(
                    "ustura.bat bulunamadı.\n\nBeklenen yer:\n" + bat +
                    "\n\nustura.exe dosyasını ustura.bat ile aynı klasöre koyun.",
                    "USTURA",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }

            var psi = new ProcessStartInfo
            {
                FileName = bat,
                WorkingDirectory = dir,
                UseShellExecute = true,
                // WindowStyle left default so bat's own console/min behavior applies
            };
            Process.Start(psi);
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                "USTURA başlatılamadı:\n" + ex.Message,
                "USTURA",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
        }
    }
}
