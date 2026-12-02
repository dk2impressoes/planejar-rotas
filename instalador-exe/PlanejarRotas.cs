// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Planejar Rotas com Checklist para Windows: um programa só, sem PowerShell, sem janelas escondidas
// e sem administrador. Faz quatro coisas, conforme de onde é aberto:
//   1) Aberto do Downloads (ou de qualquer outra pasta): pergunta e instala em %LOCALAPPDATA%\PlanejarRotas,
//      cria os atalhos e o item em "Aplicativos instalados".
//   2) Aberto pelo atalho: confere se há versão nova no site (só baixa arquivos cujo SHA-256 bate com o
//      manifesto publicado), liga o servidor local http://localhost:47800 e abre o app numa janela própria.
//      O servidor desliga sozinho depois de 30 minutos sem uso.
//   3) /desinstalar: remove atalhos, o item de "Aplicativos instalados" e a pasta do programa.
//      As viagens ficam guardadas no navegador e não são apagadas.
//   4) /apagar:<pasta>: etapa final da desinstalação (roda de uma cópia temporária e apaga a pasta).
// Compilado com o csc do .NET Framework 4 (C# 5): sem recursos de C# mais novos.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Planejar Rotas com Checklist")]
[assembly: AssemblyDescription("Planejar rotas, pedágios, combustível e o que levar na viagem.")]
[assembly: AssemblyProduct("Planejar Rotas com Checklist")]
[assembly: AssemblyCompany("Grupo DK2")]
[assembly: AssemblyCopyright("(c) 2026 Grupo DK2")]
[assembly: AssemblyVersion("13.8.0.0")]
[assembly: AssemblyFileVersion("13.8.0.0")]

static class PlanejarRotas
{
    const string Versao = "13.8.0";
    const string Titulo = "Planejar Rotas com Checklist";
    const string Site = "https://dk2impressoes.github.io/planejar-rotas/";
    const int Porta = 47800;
    const string ChaveRegistro = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\PlanejarRotas";
    static readonly TimeSpan TempoSemUso = TimeSpan.FromMinutes(30);

    static string Pasta { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PlanejarRotas"); } }
    static string ExeInstalado { get { return Path.Combine(Pasta, "PlanejarRotas.exe"); } }
    static string PastaApp { get { return Path.Combine(Pasta, "app"); } }
    static string Endereco { get { return "http://localhost:" + Porta + "/"; } }

    [STAThread]
    static int Main(string[] args)
    {
        try
        {
            foreach (string a in args)
            {
                string x = a.ToLowerInvariant();
                if (x == "/desinstalar") return Desinstalar();
                if (x.StartsWith("/apagar:")) return ApagarPasta(a.Substring(8));
                if (x.StartsWith("/testar-servidor:")) return TestarServidor(a.Substring(17));
            }
            string atual = Path.GetFullPath(Assembly.GetExecutingAssembly().Location);
            if (!string.Equals(atual, Path.GetFullPath(ExeInstalado), StringComparison.OrdinalIgnoreCase)) return Instalar(atual);
            return Abrir();
        }
        catch (Exception e)
        {
            MessageBox.Show("Algo deu errado.\n\n" + e.Message, Titulo, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 2;
        }
    }

    // ---------- 1) Instalação ----------
    static int Instalar(string exeAtual)
    {
        var r = MessageBox.Show(
            "Instalar o Planejar Rotas com Checklist neste computador?\n\n" +
            "• Não precisa de administrador.\n" +
            "• Cria o atalho \"Planejar Rotas\" na Área de Trabalho e no menu Iniciar.\n" +
            "• Suas viagens já salvas não são apagadas.",
            Titulo, MessageBoxButtons.YesNo, MessageBoxIcon.Question);
        if (r != DialogResult.Yes) return 1;

        Directory.CreateDirectory(Pasta);
        // Versão anterior (feita com scripts): os arquivos antigos saem; as viagens ficam no navegador.
        foreach (string velho in new[] { "servidor.ps1", "iniciar.ps1", "instalar.ps1", "desinstalar.ps1", "Desinstalar.cmd", "LEIA-ME.txt", "planejar-rotas.ico" })
            TentarApagar(Path.Combine(Pasta, velho));

        // App: troca a pasta inteira pela que vem dentro deste programa.
        string temp = Path.Combine(Path.GetTempPath(), "PlanejarRotas-" + Guid.NewGuid().ToString("N"));
        try
        {
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.zip"))
            {
                if (s == null) throw new Exception("O pacote do app não está dentro do instalador.");
                using (var zip = new ZipArchive(s, ZipArchiveMode.Read)) zip.ExtractToDirectory(temp);
            }
            if (Directory.Exists(PastaApp)) Directory.Delete(PastaApp, true);
            Directory.Move(temp, PastaApp);
        }
        finally { if (Directory.Exists(temp)) TentarApagarPasta(temp); }

        // O próprio programa fica na pasta, para os atalhos e a desinstalação.
        bool mesmoArquivo = string.Equals(Path.GetFullPath(exeAtual), Path.GetFullPath(ExeInstalado), StringComparison.OrdinalIgnoreCase);
        if (!mesmoArquivo) File.Copy(exeAtual, ExeInstalado, true);

        CriarAtalho(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Planejar Rotas.lnk"));
        CriarAtalho(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Planejar Rotas.lnk"));
        Registrar();

        MessageBox.Show("Pronto! O Planejar Rotas foi instalado.\n\n" +
            "Para abrir depois, use o atalho \"Planejar Rotas\".\n" +
            "Para remover: Configurações > Aplicativos > Aplicativos instalados.",
            Titulo, MessageBoxButtons.OK, MessageBoxIcon.Information);
        Process.Start(new ProcessStartInfo(ExeInstalado) { WorkingDirectory = Pasta, UseShellExecute = true });
        return 0;
    }

    // Atalho .lnk pelo componente do próprio Windows (WScript.Shell).
    static void CriarAtalho(string caminho)
    {
        Type tipo = Type.GetTypeFromProgID("WScript.Shell");
        object shell = Activator.CreateInstance(tipo);
        object atalho = tipo.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { caminho });
        Type t = atalho.GetType();
        t.InvokeMember("TargetPath", BindingFlags.SetProperty, null, atalho, new object[] { ExeInstalado });
        t.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, atalho, new object[] { Pasta });
        t.InvokeMember("IconLocation", BindingFlags.SetProperty, null, atalho, new object[] { ExeInstalado + ",0" });
        t.InvokeMember("Description", BindingFlags.SetProperty, null, atalho, new object[] { Titulo });
        t.InvokeMember("Save", BindingFlags.InvokeMethod, null, atalho, null);
    }

    // Item em "Aplicativos instalados" (só do usuário atual).
    static void Registrar()
    {
        using (RegistryKey k = Registry.CurrentUser.CreateSubKey(ChaveRegistro))
        {
            k.SetValue("DisplayName", Titulo);
            k.SetValue("DisplayVersion", Versao);
            k.SetValue("Publisher", "Grupo DK2");
            k.SetValue("InstallLocation", Pasta);
            k.SetValue("DisplayIcon", ExeInstalado + ",0");
            k.SetValue("UninstallString", "\"" + ExeInstalado + "\" /desinstalar");
            k.SetValue("URLInfoAbout", Site);
            k.SetValue("InstallDate", DateTime.Now.ToString("yyyyMMdd"));
            k.SetValue("NoModify", 1, RegistryValueKind.DWord);
            k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }
    }

    // ---------- 2) Abrir o app ----------
    static int Abrir()
    {
        if (ServidorRespondendo())
        {
            AbrirNavegador();
            return 0;
        }
        Atualizar();
        var servidor = new Servidor(PastaApp, Porta);
        if (!servidor.Ligar())
        {
            MessageBox.Show("A porta " + Porta + " deste computador está ocupada por outro programa. Feche-o e abra o Planejar Rotas de novo.",
                Titulo, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 3;
        }
        AbrirNavegador();
        // Fica ligado enquanto o app estiver em uso; desliga sozinho depois de 30 minutos parado.
        while (DateTime.UtcNow - servidor.UltimoUso < TempoSemUso) Thread.Sleep(15000);
        servidor.Desligar();
        return 0;
    }

    static bool ServidorRespondendo()
    {
        try
        {
            var pedido = (HttpWebRequest)WebRequest.Create(Endereco + "__planejar-rotas");
            pedido.Timeout = 1500;
            pedido.Proxy = null;
            using (var resp = (HttpWebResponse)pedido.GetResponse())
            using (var leitor = new StreamReader(resp.GetResponseStream()))
                return leitor.ReadToEnd() == "ok";
        }
        catch { return false; }
    }

    static void AbrirNavegador()
    {
        string[] navegadores = {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
        };
        foreach (string n in navegadores)
        {
            if (!File.Exists(n)) continue;
            Process.Start(new ProcessStartInfo(n, "--app=" + Endereco) { UseShellExecute = false });   // janela própria, sem barra de endereço
            return;
        }
        Process.Start(new ProcessStartInfo(Endereco) { UseShellExecute = true });                  // navegador padrão
    }

    // Atualização a partir do site publicado: baixa só o que mudou e só aceita arquivo íntegro.
    // Tudo é conferido antes de trocar (nunca mistura versões). Sem internet, segue com o que já tem.
    static void Atualizar()
    {
        string registro = Path.Combine(Pasta, "atualizacao.log");
        string temp = Path.Combine(Path.GetTempPath(), "PlanejarRotas-atualizacao-" + Guid.NewGuid().ToString("N"));
        try
        {
            ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
            string manifestoTexto;
            using (var web = new ClienteWeb(8000)) manifestoTexto = web.DownloadString(Site + "dados/manifesto.json");
            var manifesto = (Dictionary<string, object>)new JavaScriptSerializer { MaxJsonLength = 50000000 }.DeserializeObject(manifestoTexto);
            var novos = new List<string>();
            string raiz = Path.GetFullPath(PastaApp) + Path.DirectorySeparatorChar;
            using (var web = new ClienteWeb(20000))
            {
                foreach (object o in (IEnumerable)manifesto["arquivos"])
                {
                    var a = (Dictionary<string, object>)o;
                    string caminho = (string)a["caminho"], sha = ((string)a["sha256"]).ToLowerInvariant();
                    string local = Path.GetFullPath(Path.Combine(PastaApp, caminho));
                    if (!local.StartsWith(raiz, StringComparison.OrdinalIgnoreCase)) throw new Exception("caminho inválido no manifesto: " + caminho);
                    if (File.Exists(local) && Sha256(local) == sha) continue;
                    string destino = Path.Combine(temp, caminho);
                    Directory.CreateDirectory(Path.GetDirectoryName(destino));
                    web.DownloadFile(Site + caminho, destino);
                    if (Sha256(destino) != sha) throw new Exception("arquivo corrompido: " + caminho);
                    novos.Add(caminho);
                }
                Directory.CreateDirectory(temp);
                web.DownloadFile(Site + "sw.js", Path.Combine(temp, "sw.js"));
            }
            foreach (string c in novos)
            {
                string destino = Path.Combine(PastaApp, c);
                Directory.CreateDirectory(Path.GetDirectoryName(destino));
                File.Copy(Path.Combine(temp, c), destino, true);
            }
            File.Copy(Path.Combine(temp, "sw.js"), Path.Combine(PastaApp, "sw.js"), true);
            File.WriteAllText(Path.Combine(PastaApp, @"dados\manifesto.json"), manifestoTexto, new UTF8Encoding(false));
            Registro(registro, "atualizado: " + novos.Count + " arquivo(s) novo(s), conjunto " + manifesto["versao_conjunto"]);
        }
        catch (Exception e) { Registro(registro, "sem atualização agora, nada foi trocado: " + e.Message); }
        finally { TentarApagarPasta(temp); }
    }

    sealed class ClienteWeb : WebClient
    {
        readonly int espera;
        public ClienteWeb(int esperaMs) { espera = esperaMs; Headers.Add("User-Agent", "PlanejarRotas-Windows/" + Versao); Encoding = Encoding.UTF8; }
        protected override WebRequest GetWebRequest(Uri endereco)
        {
            WebRequest p = base.GetWebRequest(endereco);
            p.Timeout = espera;
            return p;
        }
    }

    static string Sha256(string arquivo)
    {
        using (var sha = SHA256.Create())
        using (var f = File.OpenRead(arquivo))
            return BitConverter.ToString(sha.ComputeHash(f)).Replace("-", "").ToLowerInvariant();
    }

    static void Registro(string arquivo, string texto)
    {
        try { File.AppendAllText(arquivo, DateTime.Now.ToString("yyyy-MM-dd HH:mm") + " " + texto + Environment.NewLine, new UTF8Encoding(false)); } catch { }
    }

    // Usado só pelos testes automáticos: liga o servidor numa pasta por 20 segundos, sem abrir navegador.
    static int TestarServidor(string pasta)
    {
        var servidor = new Servidor(pasta, Porta);
        if (!servidor.Ligar()) return 3;
        Thread.Sleep(20000);
        servidor.Desligar();
        return 0;
    }

    // ---------- 3) Desinstalar ----------
    static int Desinstalar()
    {
        var r = MessageBox.Show("Remover o Planejar Rotas deste computador?\n\n" +
            "As viagens ficam guardadas no navegador. Para levá-las a outro aparelho, use antes, no app, " +
            "Configurações e ajuda > Salvar, importar ou restaurar.",
            Titulo, MessageBoxButtons.YesNo, MessageBoxIcon.Question);
        if (r != DialogResult.Yes) return 1;
        PararServidor();
        TentarApagar(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Planejar Rotas.lnk"));
        TentarApagar(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Planejar Rotas.lnk"));
        try { Registry.CurrentUser.DeleteSubKeyTree(ChaveRegistro); } catch { }
        TentarApagarPasta(PastaApp);
        // O programa não consegue apagar a si mesmo enquanto roda: uma cópia temporária termina o serviço.
        string copia = Path.Combine(Path.GetTempPath(), "PlanejarRotas-remover-" + Guid.NewGuid().ToString("N") + ".exe");
        File.Copy(Assembly.GetExecutingAssembly().Location, copia, true);
        Process.Start(new ProcessStartInfo(copia, "\"/apagar:" + Pasta + "\"") { UseShellExecute = false });
        MessageBox.Show("Planejar Rotas removido.", Titulo, MessageBoxButtons.OK, MessageBoxIcon.Information);
        return 0;
    }

    static int ApagarPasta(string pasta)
    {
        // Só apaga a pasta do próprio programa.
        if (!string.Equals(Path.GetFullPath(pasta).TrimEnd('\\'), Path.GetFullPath(Pasta).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase)) return 4;
        for (int i = 0; i < 20 && Directory.Exists(pasta); i++)
        {
            try { Directory.Delete(pasta, true); } catch { Thread.Sleep(500); }
        }
        return 0;
    }

    static void PararServidor()
    {
        try
        {
            var pedido = (HttpWebRequest)WebRequest.Create(Endereco + "__planejar-rotas/parar");
            pedido.Timeout = 1500;
            pedido.Proxy = null;
            using (pedido.GetResponse()) { }
        }
        catch { }
        Thread.Sleep(500);
    }

    static void TentarApagar(string arquivo) { try { if (File.Exists(arquivo)) File.Delete(arquivo); } catch { } }
    static void TentarApagarPasta(string pasta) { try { if (Directory.Exists(pasta)) Directory.Delete(pasta, true); } catch { } }

    // ---------- Servidor local (só neste computador) ----------
    sealed class Servidor
    {
        readonly string raiz;
        readonly int porta;
        readonly List<TcpListener> ouvintes = new List<TcpListener>();
        volatile bool ligado;
        long ultimoUso = DateTime.UtcNow.Ticks;
        public DateTime UltimoUso { get { return new DateTime(Interlocked.Read(ref ultimoUso), DateTimeKind.Utc); } }

        static readonly Dictionary<string, string> Tipos = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
            { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".mjs", "text/javascript; charset=utf-8" },
            { ".css", "text/css; charset=utf-8" }, { ".json", "application/json; charset=utf-8" }, { ".geojson", "application/geo+json; charset=utf-8" },
            { ".webmanifest", "application/manifest+json" }, { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".svg", "image/svg+xml" },
            { ".ico", "image/x-icon" }, { ".pdf", "application/pdf" }, { ".txt", "text/plain; charset=utf-8" },
        };

        public Servidor(string raiz, int porta) { this.raiz = Path.GetFullPath(raiz) + Path.DirectorySeparatorChar; this.porta = porta; }

        // Escuta só no próprio computador (127.0.0.1 e ::1). Ninguém da rede alcança.
        public bool Ligar()
        {
            foreach (IPAddress ip in new[] { IPAddress.Loopback, IPAddress.IPv6Loopback })
            {
                try { var o = new TcpListener(ip, porta); o.Start(); ouvintes.Add(o); } catch { }
            }
            if (ouvintes.Count == 0) return false;
            ligado = true;
            foreach (TcpListener o in ouvintes)
            {
                TcpListener ouvinte = o;
                var t = new Thread(() => Escutar(ouvinte)) { IsBackground = true };
                t.Start();
            }
            return true;
        }

        public void Desligar()
        {
            ligado = false;
            foreach (TcpListener o in ouvintes) { try { o.Stop(); } catch { } }
        }

        void Escutar(TcpListener ouvinte)
        {
            while (ligado)
            {
                TcpClient cliente;
                try { cliente = ouvinte.AcceptTcpClient(); } catch { return; }
                ThreadPool.QueueUserWorkItem(_ => Atender(cliente));
            }
        }

        void Atender(TcpClient cliente)
        {
            using (cliente)
            {
                try
                {
                    cliente.ReceiveTimeout = 10000;
                    NetworkStream rede = cliente.GetStream();
                    string linha = LerLinha(rede);
                    while (true) { string cabecalho = LerLinha(rede); if (string.IsNullOrEmpty(cabecalho)) break; }
                    if (linha == null) return;
                    string[] partes = linha.Split(' ');
                    if (partes.Length < 2) { Responder(rede, 400, "text/plain", Encoding.UTF8.GetBytes("400"), false); return; }
                    string metodo = partes[0];
                    bool soCabecalho = metodo == "HEAD";
                    if (metodo != "GET" && !soCabecalho) { Responder(rede, 405, "text/plain", Encoding.UTF8.GetBytes("405"), false); return; }
                    Interlocked.Exchange(ref ultimoUso, DateTime.UtcNow.Ticks);
                    string caminho = Uri.UnescapeDataString(partes[1].Split('?')[0]);
                    if (caminho == "/__planejar-rotas") { Responder(rede, 200, "text/plain", Encoding.UTF8.GetBytes("ok"), soCabecalho); return; }
                    if (caminho == "/__planejar-rotas/parar")
                    {
                        Responder(rede, 200, "text/plain", Encoding.UTF8.GetBytes("ok"), soCabecalho);
                        Interlocked.Exchange(ref ultimoUso, DateTime.MinValue.Ticks);
                        return;
                    }
                    if (caminho.EndsWith("/")) caminho += "index.html";
                    string arquivo = Path.GetFullPath(Path.Combine(raiz, caminho.TrimStart('/').Replace('/', Path.DirectorySeparatorChar)));
                    if (!arquivo.StartsWith(raiz, StringComparison.OrdinalIgnoreCase) || !File.Exists(arquivo))
                    {
                        Responder(rede, 404, "text/plain", Encoding.UTF8.GetBytes("404"), soCabecalho);
                        return;
                    }
                    string tipo;
                    if (!Tipos.TryGetValue(Path.GetExtension(arquivo), out tipo)) tipo = "application/octet-stream";
                    Responder(rede, 200, tipo, File.ReadAllBytes(arquivo), soCabecalho);
                }
                catch { }
            }
        }

        static string LerLinha(Stream s)
        {
            var b = new StringBuilder();
            int c;
            while ((c = s.ReadByte()) != -1)
            {
                if (c == '\n') return b.ToString().TrimEnd('\r');
                if (b.Length > 8192) return null;
                b.Append((char)c);
            }
            return b.Length > 0 ? b.ToString() : null;
        }

        static void Responder(Stream s, int codigo, string tipo, byte[] corpo, bool soCabecalho)
        {
            string texto = codigo == 200 ? "OK" : codigo == 404 ? "Not Found" : codigo == 405 ? "Method Not Allowed" : "Bad Request";
            string cab = "HTTP/1.1 " + codigo + " " + texto + "\r\n" +
                "Content-Type: " + tipo + "\r\n" +
                "Content-Length: " + corpo.Length + "\r\n" +
                "X-Content-Type-Options: nosniff\r\n" +
                "Cache-Control: no-cache\r\n" +
                "Connection: close\r\n\r\n";
            byte[] c = Encoding.ASCII.GetBytes(cab);
            s.Write(c, 0, c.Length);
            if (!soCabecalho) s.Write(corpo, 0, corpo.Length);
            s.Flush();
        }
    }
}
