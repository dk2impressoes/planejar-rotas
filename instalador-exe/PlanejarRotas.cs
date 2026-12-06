// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Planejar Rotas com Checklist para Windows: um programa só, sem PowerShell, sem janelas escondidas
// e sem administrador. Faz quatro coisas, conforme de onde é aberto:
//   1) Aberto do Downloads (ou de qualquer outra pasta): pergunta e instala em %LOCALAPPDATA%\PlanejarRotas,
//      cria os atalhos e o item em "Aplicativos instalados".
//   2) Aberto pelo atalho: confere se há versão nova no site (só baixa arquivos cujo SHA-256 bate com o
//      manifesto publicado), liga o servidor local http://localhost:47800 e abre o app na JANELA DO PRÓPRIO
//      PROGRAMA (WebView2, o motor do Edge que já vem no Windows). O servidor desliga quando a janela fecha.
//      Sem o WebView2, abre como antes, numa janela do Edge/Chrome.
//      Links de viagem: o endereço planejar-rotas:#viagem=... (ou um link https com #viagem=) abre a viagem
//      no programa; se ele já estiver aberto, a mesma janela recebe a viagem.
//   3) /desinstalar: remove atalhos, o item de "Aplicativos instalados", o endereço planejar-rotas: e a pasta
//      do programa (com as viagens guardadas na janela do programa).
//   4) /apagar:<pasta>: etapa final da desinstalação (roda de uma cópia temporária e apaga a pasta).
// Compilado com o csc do .NET Framework 4 (C# 5): sem recursos de C# mais novos.
// As bibliotecas do WebView2 (Microsoft, licença em instalador-exe\webview2) vão dentro do .exe e são
// gravadas na pasta do programa na instalação.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Rotas DK²")]
[assembly: AssemblyDescription("Planejar rotas, pedágios, combustível e o que levar na viagem.")]
[assembly: AssemblyProduct("Rotas DK²")]
[assembly: AssemblyCompany("Grupo DK2")]
[assembly: AssemblyCopyright("(c) 2026 Grupo DK2")]
[assembly: AssemblyVersion("13.12.0.0")]
[assembly: AssemblyFileVersion("13.12.0.0")]

static class PlanejarRotas
{
    const string Versao = "13.12.0";
    public const string Titulo = "Rotas DK²";
    const string Protocolo = "planejar-rotas";
    const string ChaveProtocolo = @"Software\Classes\" + Protocolo;
    static readonly string[] Bibliotecas = { "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll", "LICENCA-WEBVIEW2.txt" };
    static Janela janela;   // a janela aberta neste processo (recebe as viagens de um segundo clique)
    const string Site = "https://grupodk2.com.br/rotas/app/";
    const int Porta = 47800;
    const string ChaveRegistro = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\PlanejarRotas";
    static readonly TimeSpan TempoSemUso = TimeSpan.FromMinutes(30);

    static string Pasta { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PlanejarRotas"); } }
    static string ExeInstalado { get { return Path.Combine(Pasta, "PlanejarRotas.exe"); } }
    static string PastaApp { get { return Path.Combine(Pasta, "app"); } }
    static string PastaJanela { get { return Path.Combine(Pasta, "janela"); } }   // viagens e cache da janela do programa
    public static string Endereco { get { return "http://localhost:" + Porta + "/"; } }

    [STAThread]
    static int Main(string[] args)
    {
        try
        {
            string viagem = null;
            foreach (string a in args)
            {
                string x = a.ToLowerInvariant();
                if (x == "/desinstalar") return Desinstalar();
                if (x.StartsWith("/apagar:")) return ApagarPasta(a.Substring(8));
                if (x.StartsWith("/testar-servidor:")) return TestarServidor(a.Substring(17));
                if (viagem == null) viagem = TrechoDaViagem(a);
            }
            string atual = Path.GetFullPath(Assembly.GetExecutingAssembly().Location);
            if (!string.Equals(atual, Path.GetFullPath(ExeInstalado), StringComparison.OrdinalIgnoreCase)) return Instalar(atual);
            return Abrir(viagem);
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
            "Instalar o Rotas DK² neste computador?\n\n" +
            "• Não precisa de administrador.\n" +
            "• Cria o atalho \"Rotas DK²\" na Área de Trabalho e no menu Iniciar.\n" +
            "• Abre numa janela própria e recebe os links de viagem.\n" +
            "• Suas viagens já salvas não são apagadas.",
            Titulo, MessageBoxButtons.YesNo, MessageBoxIcon.Question);
        if (r != DialogResult.Yes) return 1;

        Directory.CreateDirectory(Pasta);
        // Se o programa estiver aberto, ele fecha antes da troca (a versão anterior leva até ~15 s para soltar a porta).
        PararServidor();
        for (int i = 0; i < 40 && ServidorRespondendo(); i++) Thread.Sleep(500);
        Thread.Sleep(1000);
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
        GravarBibliotecas();

        ApagarAtalhos();   // inclusive os do nome antigo, "Planejar Rotas"
        CriarAtalho(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), NomeAtalho));
        CriarAtalho(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), NomeAtalho));
        Registrar();
        RegistrarProtocolo();

        MessageBox.Show("Pronto! O Rotas DK² foi instalado.\n\n" +
            "Para abrir depois, use o atalho \"Rotas DK²\".\n" +
            "Para remover: Configurações > Aplicativos > Aplicativos instalados.",
            Titulo, MessageBoxButtons.OK, MessageBoxIcon.Information);
        Process.Start(new ProcessStartInfo(ExeInstalado) { WorkingDirectory = Pasta, UseShellExecute = true });
        return 0;
    }

    const string NomeAtalho = "Rotas DK².lnk";
    static void ApagarAtalhos()
    {
        foreach (var pasta in new[] { Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.Programs })
            foreach (var nome in new[] { NomeAtalho, "Planejar Rotas.lnk" })
                TentarApagar(Path.Combine(Environment.GetFolderPath(pasta), nome));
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

    // Endereço planejar-rotas: (links de viagem). Só do usuário atual, sem administrador.
    static void RegistrarProtocolo()
    {
        using (RegistryKey k = Registry.CurrentUser.CreateSubKey(ChaveProtocolo))
        {
            k.SetValue("", "URL:" + Titulo);
            k.SetValue("URL Protocol", "");
            using (RegistryKey i = k.CreateSubKey("DefaultIcon")) i.SetValue("", ExeInstalado + ",0");
            using (RegistryKey c = k.CreateSubKey(@"shell\open\command")) c.SetValue("", "\"" + ExeInstalado + "\" \"%1\"");
        }
    }

    // Bibliotecas do WebView2 que vêm dentro do .exe: gravadas ao lado do programa (só se mudaram).
    static void GravarBibliotecas()
    {
        string arq = (Environment.GetEnvironmentVariable("PROCESSOR_ARCHITECTURE") ?? "").ToUpperInvariant();
        string loader = arq == "ARM64" ? "arm64" : arq == "X86" ? "x86" : "x64";
        foreach (string nome in Bibliotecas)
        {
            string recurso = "wv2/" + (nome == "WebView2Loader.dll" ? "WebView2Loader-" + loader + ".dll" : nome);
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(recurso))
            {
                if (s == null) throw new Exception("Falta dentro do programa: " + recurso);
                var bytes = new byte[s.Length];
                int lidos = 0;
                while (lidos < bytes.Length) { int n = s.Read(bytes, lidos, bytes.Length - lidos); if (n <= 0) break; lidos += n; }
                string destino = Path.Combine(Pasta, nome);
                if (File.Exists(destino) && IguaisAoArquivo(bytes, destino)) continue;
                File.WriteAllBytes(destino, bytes);
            }
        }
    }

    static bool IguaisAoArquivo(byte[] bytes, string arquivo)
    {
        if (new FileInfo(arquivo).Length != bytes.Length) return false;
        using (var sha = SHA256.Create())
            return Convert.ToBase64String(sha.ComputeHash(bytes)) == Convert.ToBase64String(sha.ComputeHash(File.ReadAllBytes(arquivo)));
    }

    // Do argumento (planejar-rotas:#viagem=..., planejar-rotas://viagem=... ou https://...#viagem=...) tira "#viagem=...".
    // Só aceita caracteres de endereço; qualquer outra coisa é ignorada.
    static string TrechoDaViagem(string arg)
    {
        if (string.IsNullOrEmpty(arg)) return null;
        int i = arg.IndexOf("viagem=", StringComparison.OrdinalIgnoreCase);
        if (i < 0) return null;
        string codigo = arg.Substring(i + 7).TrimEnd('/');
        if (codigo.Length == 0 || codigo.Length > 60000) return null;
        foreach (char c in codigo)
            if (!(char.IsLetterOrDigit(c) && c < 128) && "-_.~%+=/!*'(),;:@&$".IndexOf(c) < 0) return null;
        return "#viagem=" + codigo;
    }

    // ---------- 2) Abrir o app ----------
    static int Abrir(string viagem)
    {
        if (ServidorRespondendo())
        {
            // Já aberto: a janela que está aberta recebe a viagem e vem para a frente.
            AllowSetForegroundWindow(-1);
            if (PedirAoAberto(viagem)) return 0;
            // Versão anterior (sem janela própria) aberta: ela fecha e esta abre no lugar.
            PararServidor();
            for (int i = 0; i < 40 && ServidorRespondendo(); i++) Thread.Sleep(500);
        }
        // Quem usava a versão anterior (sem janela própria) já tem o registro de atualização e ainda não tem a pasta da janela.
        // Conferido antes de Atualizar(), que cria o registro numa instalação nova.
        bool vinhaDaAnterior = !Directory.Exists(PastaJanela) && File.Exists(Path.Combine(Pasta, "atualizacao.log"));
        Atualizar();
        var servidor = new Servidor(PastaApp, Porta);
        bool ligou = false;
        for (int i = 0; i < 20 && !(ligou = servidor.Ligar()); i++) Thread.Sleep(1000);
        if (!ligou)
        {
            MessageBox.Show("A porta " + Porta + " deste computador está ocupada por outro programa. Feche-o e abra o Rotas DK² de novo.",
                Titulo, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 3;
        }
        bool abriuJanela = false;
        try
        {
            GravarBibliotecas();
            RegistrarProtocolo();
            abriuJanela = MostrarJanela(viagem, vinhaDaAnterior);
        }
        catch (Exception e) { Registro(Path.Combine(Pasta, "atualizacao.log"), "janela própria indisponível, abrindo no navegador: " + e.Message); }
        if (!abriuJanela)
        {
            // Sem WebView2: como na versão anterior, numa janela do Edge/Chrome; desliga 30 minutos depois do último uso.
            AbrirNavegador(viagem);
            while (DateTime.UtcNow - servidor.UltimoUso < TempoSemUso) Thread.Sleep(15000);
        }
        servidor.Desligar();
        return 0;
    }

    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int processo);

    static bool PedirAoAberto(string viagem)
    {
        try
        {
            var pedido = (HttpWebRequest)WebRequest.Create(Endereco + "__planejar-rotas/abrir?h=" + Uri.EscapeDataString(viagem ?? ""));
            pedido.Timeout = 3000;
            pedido.Proxy = null;
            using (var resp = (HttpWebResponse)pedido.GetResponse())
            using (var leitor = new StreamReader(resp.GetResponseStream()))
                return leitor.ReadToEnd() == "ok";
        }
        catch { return false; }
    }

    // Separado para o Windows só carregar o WebView2 aqui (depois de gravar as bibliotecas).
    [MethodImpl(MethodImplOptions.NoInlining)]
    static bool MostrarJanela(string viagem, bool vinhaDaAnterior)
    {
        string versaoMotor;
        try { versaoMotor = CoreWebView2Environment.GetAvailableBrowserVersionString(); } catch { versaoMotor = null; }
        if (string.IsNullOrEmpty(versaoMotor)) return false;
        // Quem usava a versão anterior tem as viagens no Edge: avisa uma vez como trazê-las.
        Directory.CreateDirectory(PastaJanela);
        Application.EnableVisualStyles();
        janela = new Janela(Endereco + (viagem ?? ""), PastaJanela, Icon.ExtractAssociatedIcon(ExeInstalado));
        if (vinhaDaAnterior)
            janela.Shown += (s, e) => janela.BeginInvoke((Action)(() =>
            {
                var r = MessageBox.Show(janela,
                    "Novidade: o Planejar Rotas agora abre na janela do próprio programa.\n\n" +
                    "As viagens da versão anterior ficaram no navegador Edge. Para trazê-las:\n" +
                    "1) Toque em \"Sim\" para abrir a versão anterior.\n" +
                    "2) Nela: Configurações e ajuda > Salvar, importar ou restaurar > Salvar.\n" +
                    "3) Aqui: Configurações e ajuda > Salvar, importar ou restaurar > Importar o arquivo salvo.\n\n" +
                    "Abrir a versão anterior agora?",
                    Titulo, MessageBoxButtons.YesNo, MessageBoxIcon.Information);
                if (r == DialogResult.Yes) AbrirNavegador(null);
            }));
        Application.Run(janela);
        return true;
    }

    // Chamado pelo servidor quando o programa é aberto de novo (atalho ou link de viagem).
    static bool TrazerJanela(string viagem)
    {
        Janela j = janela;
        if (j == null || j.IsDisposed) return false;
        j.BeginInvoke((Action)(() => j.Trazer(viagem)));
        return true;
    }

    static void FecharJanela()
    {
        Janela j = janela;
        if (j != null && !j.IsDisposed) j.BeginInvoke((Action)(() => j.Close()));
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

    static void AbrirNavegador(string viagem)
    {
        string endereco = Endereco + (viagem ?? "");
        string[] navegadores = {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
        };
        foreach (string n in navegadores)
        {
            if (!File.Exists(n)) continue;
            Process.Start(new ProcessStartInfo(n, "\"--app=" + endereco + "\"") { UseShellExecute = false });   // janela sem barra de endereço
            return;
        }
        Process.Start(new ProcessStartInfo(endereco) { UseShellExecute = true });                  // navegador padrão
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
        var r = MessageBox.Show("Remover o Rotas DK² deste computador?\n\n" +
            "ATENÇÃO: as viagens guardadas no programa serão apagadas junto. Para guardá-las, toque em \"Não\" e, no app, use antes " +
            "Configurações e ajuda > Salvar, importar ou restaurar > Salvar.",
            Titulo, MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
        if (r != DialogResult.Yes) return 1;
        PararServidor();
        for (int i = 0; i < 40 && ServidorRespondendo(); i++) Thread.Sleep(500);
        ApagarAtalhos();
        try { Registry.CurrentUser.DeleteSubKeyTree(ChaveRegistro); } catch { }
        try { Registry.CurrentUser.DeleteSubKeyTree(ChaveProtocolo); } catch { }
        TentarApagarPasta(PastaApp);
        // O programa não consegue apagar a si mesmo enquanto roda: uma cópia temporária termina o serviço.
        string copia = Path.Combine(Path.GetTempPath(), "PlanejarRotas-remover-" + Guid.NewGuid().ToString("N") + ".exe");
        File.Copy(Assembly.GetExecutingAssembly().Location, copia, true);
        Process.Start(new ProcessStartInfo(copia, "\"/apagar:" + Pasta + "\"") { UseShellExecute = false });
        MessageBox.Show("Rotas DK² removido.", Titulo, MessageBoxButtons.OK, MessageBoxIcon.Information);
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
                        FecharJanela();
                        return;
                    }
                    if (caminho == "/__planejar-rotas/abrir")
                    {
                        // Só vem deste computador (o servidor só escuta 127.0.0.1/::1); a viagem é conferida de novo.
                        int q = partes[1].IndexOf("?h=", StringComparison.Ordinal);
                        string viagem = q < 0 ? null : TrechoDaViagem(Uri.UnescapeDataString(partes[1].Substring(q + 3)));
                        bool ok = TrazerJanela(viagem);
                        Responder(rede, ok ? 200 : 404, "text/plain", Encoding.UTF8.GetBytes(ok ? "ok" : "404"), soCabecalho);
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
                if (b.Length > 200000) return null;   // cabe um link de viagem grande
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

// ---------- Janela do programa (WebView2) ----------
// Mostra o app servido em http://localhost:47800/. Endereços de fora (mapas, WhatsApp, e-mail) abrem no navegador.
sealed class Janela : Form
{
    readonly WebView2 web = new WebView2();
    readonly string inicio;

    public Janela(string endereco, string pastaDados, Icon icone)
    {
        inicio = PlanejarRotas.Endereco;
        Text = PlanejarRotas.Titulo;
        Icon = icone;
        StartPosition = FormStartPosition.CenterScreen;
        Rectangle tela = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1280, tela.Width * 9 / 10), Math.Min(900, tela.Height * 9 / 10));
        MinimumSize = new Size(360, 480);
        BackColor = Color.White;
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = Color.White;
        web.CreationProperties = new CoreWebView2CreationProperties { UserDataFolder = pastaDados, Language = "pt-BR" };
        web.CoreWebView2InitializationCompleted += (s, e) =>
        {
            if (!e.IsSuccess)
            {
                MessageBox.Show(this, "Não foi possível abrir a janela do programa.\n\n" + e.InitializationException.Message, PlanejarRotas.Titulo,
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
                return;
            }
            CoreWebView2 n = web.CoreWebView2;
            n.Settings.IsStatusBarEnabled = false;
            n.Settings.AreDevToolsEnabled = false;
            n.Settings.IsZoomControlEnabled = true;
            n.DocumentTitleChanged += (s2, e2) => { string t = n.DocumentTitle; Text = string.IsNullOrEmpty(t) || t.StartsWith("localhost") ? PlanejarRotas.Titulo : t; };
            n.NavigationStarting += (s2, e2) => { if (!DoApp(e2.Uri)) { e2.Cancel = true; AbrirFora(e2.Uri); } };
            n.NewWindowRequested += (s2, e2) =>
            {
                e2.Handled = true;
                if (DoApp(e2.Uri) && e2.Uri.StartsWith(inicio)) n.Navigate(e2.Uri); else AbrirFora(e2.Uri);
            };
        };
        Controls.Add(web);
        web.Source = new Uri(endereco);
    }

    bool DoApp(string uri)
    {
        return uri.StartsWith(inicio, StringComparison.OrdinalIgnoreCase) || uri.StartsWith("about:") || uri.StartsWith("blob:") || uri.StartsWith("data:");
    }

    static void AbrirFora(string uri)
    {
        Uri u;
        if (!Uri.TryCreate(uri, UriKind.Absolute, out u)) return;
        string e = u.Scheme.ToLowerInvariant();
        if (e != "https" && e != "http" && e != "mailto" && e != "tel" && e != "whatsapp") return;   // nada de programas ou arquivos locais
        try { Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); } catch { }
    }

    // Programa aberto de novo: traz a janela para a frente e, se veio uma viagem, abre a viagem.
    public void Trazer(string viagem)
    {
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
        TopMost = true; TopMost = false;
        if (!string.IsNullOrEmpty(viagem))
        {
            if (web.CoreWebView2 != null) web.CoreWebView2.Navigate(inicio + viagem);
            else web.Source = new Uri(inicio + viagem);
        }
    }
}
