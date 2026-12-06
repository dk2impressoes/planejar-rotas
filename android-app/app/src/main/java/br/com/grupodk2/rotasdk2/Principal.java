// © 2026 Grupo DK² — Rotas DK² para Android. Forjada para programar o futuro.
// O app inteiro vem dentro do APK e roda aqui, sem navegador. Os arquivos ficam no próprio celular
// (pasta interna "app"). O endereço https://grupodk2.com.br/rotas/app/ é só o "nome" interno: tudo o que é
// pedido nele é entregue da pasta do celular, sem internet. A internet só é usada para mapas, endereços e
// para trazer versões novas e os dados do dia (preços, pedágios, feriados), conferidos antes de trocar.
package br.com.grupodk2.rotasdk2;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintManager;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class Principal extends Activity {
    static final String INICIO = "https://grupodk2.com.br/rotas/app/";
    static final String HOST = "grupodk2.com.br";
    static final String PREFIXO = "/rotas/app/";

    private static final int PEDIDO_ARQUIVO = 1;
    private static final int PEDIDO_SALVAR = 2;
    private static final int PEDIDO_LOCALIZACAO = 3;

    private WebView web;
    private Arquivos arquivos;
    private ValueCallback<Uri[]> escolhaArquivo;
    private String conteudoParaSalvar;
    private GeolocationPermissions.Callback respostaLocalizacao;
    private String origemLocalizacao;
    private Object voltar; // OnBackInvokedCallback (Android 13 em diante)

    @Override
    protected void onCreate(Bundle salvo) {
        super.onCreate(salvo);
        arquivos = new Arquivos(this);
        arquivos.prepararPrimeiraVez();

        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.parseColor("#0B5D4B"));
        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        raiz.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(raiz);
        ajustarBordas(raiz);
        configurar();

        String endereco = enderecoDoLink(getIntent());
        web.loadUrl(endereco != null ? endereco : INICIO);

        // Procura versão nova e dados do dia em segundo plano; o app aplica sozinho, como no site.
        new Thread(() -> arquivos.atualizar(), "atualizacao").start();
        registrarVoltar();
    }

    // Android 15 em diante desenha atrás das barras: a margem deixa o app entre a barra de cima, a de baixo e o teclado.
    private void ajustarBordas(View raiz) {
        raiz.setOnApplyWindowInsetsListener((v, insets) -> {
            int cima, baixo, esq, dir;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets t = insets.getInsets(WindowInsets.Type.ime());
                cima = b.top; esq = b.left; dir = b.right; baixo = Math.max(b.bottom, t.bottom);
            } else {
                cima = insets.getSystemWindowInsetTop(); esq = insets.getSystemWindowInsetLeft();
                dir = insets.getSystemWindowInsetRight(); baixo = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(esq, cima, dir, baixo);
            return insets;
        });
    }

    @SuppressWarnings("SetJavaScriptEnabled")
    private void configurar() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);          // "abrir em nova aba" vira um pedido que decidimos abaixo
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setUserAgentString(s.getUserAgentString() + " RotasDK2-Android/" + versao());

        web.addJavascriptInterface(new Ponte(), "RotasDK2");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest pedido) {
                return arquivos.responder(pedido.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) {
                Uri u = pedido.getUrl();
                if (doApp(u)) return false;       // telas do app: ficam aqui
                abrirFora(u);                      // mapas, WhatsApp, e-mail, sites: no app certo do celular
                return true;
            }
        });

        // O service worker do app (modo sem internet) também recebe os arquivos da pasta do celular.
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest pedido) {
                return arquivos.responder(pedido.getUrl());
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (escolhaArquivo != null) escolhaArquivo.onReceiveValue(null);
                escolhaArquivo = cb;
                try {
                    startActivityForResult(p.createIntent(), PEDIDO_ARQUIVO);
                } catch (ActivityNotFoundException e) {
                    escolhaArquivo = null;
                    avisar("Nenhum app para escolher arquivos neste celular.");
                    return false;
                }
                return true;
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origem, GeolocationPermissions.Callback cb) {
                if (!origem.startsWith("https://" + HOST)) { cb.invoke(origem, false, false); return; }
                if (temLocalizacao()) { cb.invoke(origem, true, false); return; }
                respostaLocalizacao = cb;
                origemLocalizacao = origem;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, PEDIDO_LOCALIZACAO);
            }
        });
    }

    static boolean doApp(Uri u) {
        return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost())
                && u.getPath() != null && (u.getPath() + "/").startsWith(PREFIXO);
    }

    private void abrirFora(Uri u) {
        try {
            Intent i;
            if ("intent".equals(u.getScheme())) {
                i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                i.setSelector(null);
            } else {
                String e = u.getScheme() == null ? "" : u.getScheme();
                if (!e.equals("https") && !e.equals("http") && !e.equals("mailto") && !e.equals("tel")
                        && !e.equals("whatsapp") && !e.equals("geo") && !e.equals("waze")) return;
                i = new Intent(Intent.ACTION_VIEW, u);
            }
            startActivity(i);
        } catch (Exception e) {
            avisar("Não encontrei um app para abrir este link.");
        }
    }

    // Link de viagem aberto pelo WhatsApp etc.: só aceita o endereço do app.
    private static String enderecoDoLink(Intent i) {
        if (i == null || !Intent.ACTION_VIEW.equals(i.getAction())) return null;
        Uri u = i.getData();
        if (!doApp(u)) return null;
        String fragmento = u.getEncodedFragment();
        return INICIO + (fragmento != null ? "#" + fragmento : "");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String endereco = enderecoDoLink(intent);
        if (endereco == null) return;
        // Mesmo endereço com outro "#": recarrega para o app ler o link novo.
        web.evaluateJavascript("location.replace(" + textoJs(endereco) + ");location.reload();", null);
    }

    private static String textoJs(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 32 || c == 0x2028 || c == 0x2029) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    // Botão voltar: volta uma tela no app; na primeira tela, fecha.
    private void registrarVoltar() {
        if (Build.VERSION.SDK_INT >= 33) {
            android.window.OnBackInvokedCallback cb = this::voltarUmaTela;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb);
            voltar = cb;
        }
    }

    private void voltarUmaTela() {
        if (web.canGoBack()) web.goBack(); else finish();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        voltarUmaTela();
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        if (pedido == PEDIDO_ARQUIVO) {
            if (escolhaArquivo != null) escolhaArquivo.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultado, dados));
            escolhaArquivo = null;
        } else if (pedido == PEDIDO_SALVAR) {
            String conteudo = conteudoParaSalvar;
            conteudoParaSalvar = null;
            if (resultado != RESULT_OK || dados == null || dados.getData() == null || conteudo == null) return;
            try (OutputStream s = getContentResolver().openOutputStream(dados.getData(), "wt")) {
                s.write(conteudo.getBytes(StandardCharsets.UTF_8));
                avisar("Arquivo salvo.");
            } catch (Exception e) {
                avisar("Não foi possível salvar o arquivo.");
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int pedido, String[] permissoes, int[] resultados) {
        if (pedido != PEDIDO_LOCALIZACAO || respostaLocalizacao == null) return;
        respostaLocalizacao.invoke(origemLocalizacao, temLocalizacao(), false);
        respostaLocalizacao = null;
    }

    private boolean temLocalizacao() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void avisar(String texto) {
        runOnUiThread(() -> Toast.makeText(this, texto, Toast.LENGTH_LONG).show());
    }

    private String versao() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && voltar != null)
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((android.window.OnBackInvokedCallback) voltar);
        web.destroy();
        super.onDestroy();
    }

    // O que o app (site/js/interface/nativo.js) pede ao Android.
    final class Ponte {
        @JavascriptInterface
        public void compartilhar(String titulo, String texto) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain")
                        .putExtra(Intent.EXTRA_SUBJECT, titulo).putExtra(Intent.EXTRA_TEXT, texto);
                startActivity(Intent.createChooser(i, "Compartilhar viagem"));
            });
        }

        @JavascriptInterface
        public void compartilharArquivo(String nome, String tipo, String conteudo, String titulo, String texto) {
            try {
                File pasta = new File(getCacheDir(), ArquivosParaEnviar.PASTA);
                pasta.mkdirs();
                File[] velhos = pasta.listFiles();
                if (velhos != null) for (File f : velhos) f.delete();
                File arq = new File(pasta, nomeSeguro(nome));
                try (FileOutputStream s = new FileOutputStream(arq)) { s.write(conteudo.getBytes(StandardCharsets.UTF_8)); }
                Uri u = ArquivosParaEnviar.endereco(arq.getName());
                runOnUiThread(() -> {
                    Intent i = new Intent(Intent.ACTION_SEND).setType(tipo)
                            .putExtra(Intent.EXTRA_STREAM, u).putExtra(Intent.EXTRA_SUBJECT, titulo).putExtra(Intent.EXTRA_TEXT, texto)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(i, "Compartilhar viagem").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                });
            } catch (Exception e) {
                avisar("Não foi possível preparar o arquivo.");
            }
        }

        @JavascriptInterface
        public void salvarArquivo(String nome, String tipo, String conteudo) {
            runOnUiThread(() -> {
                conteudoParaSalvar = conteudo;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(tipo).putExtra(Intent.EXTRA_TITLE, nomeSeguro(nome));
                try { startActivityForResult(i, PEDIDO_SALVAR); }
                catch (ActivityNotFoundException e) { conteudoParaSalvar = null; avisar("Nenhum app para salvar arquivos neste celular."); }
            });
        }

        @JavascriptInterface
        public void imprimir(String titulo) {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                String nome = titulo == null || titulo.isEmpty() ? "Rotas DK²" : titulo;
                pm.print(nome, web.createPrintDocumentAdapter(nome), null);
            });
        }
    }

    static String nomeSeguro(String nome) {
        String n = nome == null ? "" : nome.replaceAll("[^A-Za-z0-9._ -]", "_");
        if (n.isEmpty() || n.startsWith(".")) n = "arquivo" + n;
        return n.length() > 80 ? n.substring(0, 80) : n;
    }
}
