// © 2026 Grupo DK² — Rotas DK² para Android. Forjada para programar o futuro.
// Os arquivos do app no celular: a primeira cópia sai do APK; depois, versões novas e os dados do dia vêm do
// endereço publicado, um arquivo por vez, e só entram se o SHA-256 bater com o manifesto (igual ao programa do Windows).
package br.com.grupodk2.rotasdk2;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

final class Arquivos {
    private static final String REGISTRO = "RotasDK2";
    private final Context contexto;
    private final File pastaApp;

    Arquivos(Context c) {
        contexto = c.getApplicationContext();
        pastaApp = new File(contexto.getFilesDir(), "app");
    }

    // Na primeira abertura, e a cada APK novo, o app que veio dentro do APK vira a pasta do app.
    void prepararPrimeiraVez() {
        SharedPreferences p = contexto.getSharedPreferences("app", Context.MODE_PRIVATE);
        long versaoApk = versaoDoApk();
        if (p.getLong("versaoCopiada", -1) == versaoApk && new File(pastaApp, "index.html").isFile()) return;
        File nova = new File(contexto.getFilesDir(), "app-nova");
        apagar(nova);
        try {
            copiarDoApk(contexto.getAssets(), "app", nova);
            apagar(pastaApp);
            if (!nova.renameTo(pastaApp)) throw new IOException("não consegui trocar a pasta do app");
            p.edit().putLong("versaoCopiada", versaoApk).apply();
        } catch (IOException e) {
            Log.e(REGISTRO, "cópia do app falhou", e);
        }
    }

    private long versaoDoApk() {
        try {
            android.content.pm.PackageInfo i = contexto.getPackageManager().getPackageInfo(contexto.getPackageName(), 0);
            return android.os.Build.VERSION.SDK_INT >= 28 ? i.getLongVersionCode() : i.versionCode;
        } catch (Exception e) { return 0; }
    }

    private static void copiarDoApk(AssetManager a, String origem, File destino) throws IOException {
        String[] filhos = a.list(origem);
        if (filhos != null && filhos.length > 0) {
            if (!destino.mkdirs() && !destino.isDirectory()) throw new IOException("pasta " + destino);
            for (String f : filhos) copiarDoApk(a, origem + "/" + f, new File(destino, f));
            return;
        }
        try (InputStream e = a.open(origem); OutputStream s = new FileOutputStream(destino)) { copiar(e, s); }
    }

    // ---------- Entrega dos arquivos para a tela do app ----------
    WebResourceResponse responder(Uri u) {
        if (!Principal.doApp(u)) return null;                       // fora do app: internet normal
        String caminho = u.getPath().length() > Principal.PREFIXO.length() ? u.getPath().substring(Principal.PREFIXO.length()) : "";
        if (caminho.isEmpty() || caminho.endsWith("/")) caminho += "index.html";
        File f = new File(pastaApp, caminho);
        try {
            if (!f.getCanonicalPath().startsWith(pastaApp.getCanonicalPath() + File.separator) || !f.isFile()) return null;
            Map<String, String> cab = new HashMap<>();
            cab.put("Cache-Control", "no-cache");
            return new WebResourceResponse(tipo(f.getName()), "utf-8", 200, "OK", cab, new FileInputStream(f));
        } catch (IOException e) {
            return null;
        }
    }

    private static String tipo(String nome) {
        String n = nome.toLowerCase();
        if (n.endsWith(".html")) return "text/html";
        if (n.endsWith(".js") || n.endsWith(".mjs")) return "text/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".webmanifest")) return "application/manifest+json";
        if (n.endsWith(".json") || n.endsWith(".geojson")) return "application/json";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".ico")) return "image/x-icon";
        if (n.endsWith(".woff2")) return "font/woff2";
        if (n.endsWith(".pdf")) return "application/pdf";
        if (n.endsWith(".txt") || n.endsWith(".md")) return "text/plain";
        return "application/octet-stream";
    }

    // ---------- Atualização a partir do endereço publicado ----------
    // Baixa só o que mudou; tudo é conferido antes de trocar (nunca mistura versões). Sem internet, segue com o que tem.
    void atualizar() {
        File temp = new File(contexto.getCacheDir(), "atualizacao");
        apagar(temp);
        try {
            byte[] manifestoBytes = baixar(Principal.INICIO + "dados/manifesto.json");
            JSONObject manifesto = new JSONObject(new String(manifestoBytes, StandardCharsets.UTF_8));
            JSONArray lista = manifesto.getJSONArray("arquivos");
            String raiz = pastaApp.getCanonicalPath() + File.separator;
            List<String> novos = new ArrayList<>();
            for (int i = 0; i < lista.length(); i++) {
                JSONObject a = lista.getJSONObject(i);
                String caminho = a.getString("caminho"), sha = a.getString("sha256").toLowerCase();
                File local = new File(pastaApp, caminho);
                if (!local.getCanonicalPath().startsWith(raiz)) throw new IOException("caminho inválido no manifesto: " + caminho);
                if (local.isFile() && sha.equals(sha256(local))) continue;
                byte[] dados = baixar(Principal.INICIO + caminho);
                if (!sha.equals(sha256(dados))) throw new IOException("arquivo corrompido: " + caminho);
                gravar(new File(temp, caminho), dados);
                novos.add(caminho);
            }
            byte[] sw = baixar(Principal.INICIO + "sw.js");
            // Tudo conferido: agora troca.
            for (String c : novos) gravar(new File(pastaApp, c), lerTudo(new FileInputStream(new File(temp, c))));
            gravar(new File(pastaApp, "sw.js"), sw);
            gravar(new File(pastaApp, "dados/manifesto.json"), manifestoBytes);
            Log.i(REGISTRO, "atualizado: " + novos.size() + " arquivo(s), conjunto " + manifesto.optString("versao_conjunto"));
        } catch (Exception e) {
            Log.i(REGISTRO, "sem atualização agora, nada foi trocado: " + e.getMessage());
        } finally {
            apagar(temp);
        }
    }

    private static byte[] baixar(String endereco) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(endereco).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        c.setRequestProperty("User-Agent", "RotasDK2-Android");
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode() + " em " + endereco);
            return lerTudo(c.getInputStream());
        } finally {
            c.disconnect();
        }
    }

    private static byte[] lerTudo(InputStream e) throws IOException {
        try (InputStream in = e) {
            ByteArrayOutputStream s = new ByteArrayOutputStream();
            copiar(in, s);
            return s.toByteArray();
        }
    }

    private static void copiar(InputStream e, OutputStream s) throws IOException {
        byte[] b = new byte[65536];
        for (int n; (n = e.read(b)) > 0; ) s.write(b, 0, n);
    }

    private static void gravar(File f, byte[] dados) throws IOException {
        File pai = f.getParentFile();
        if (pai != null && !pai.isDirectory() && !pai.mkdirs()) throw new IOException("pasta " + pai);
        File tmp = new File(f.getPath() + ".novo");
        try (OutputStream s = new FileOutputStream(tmp)) { s.write(dados); }
        if (!tmp.renameTo(f)) { f.delete(); if (!tmp.renameTo(f)) throw new IOException("não consegui gravar " + f); }
    }

    private static String sha256(File f) throws IOException { return sha256(lerTudo(new FileInputStream(f))); }

    private static String sha256(byte[] dados) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(dados);
            StringBuilder b = new StringBuilder();
            for (byte x : h) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    static void apagar(File f) {
        if (f == null || !f.exists()) return;
        File[] filhos = f.listFiles();
        if (filhos != null) for (File x : filhos) apagar(x);
        f.delete();
    }
}
