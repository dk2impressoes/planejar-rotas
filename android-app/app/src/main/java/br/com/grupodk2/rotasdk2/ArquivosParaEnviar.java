// © 2026 Grupo DK² — Rotas DK² para Android. Forjada para programar o futuro.
// Entrega ao WhatsApp (ou outro app escolhido) o arquivo da viagem que o Rotas DK² preparou para enviar.
// Só leitura e só os arquivos da pasta de envio; nenhum outro arquivo do app fica visível.
package br.com.grupodk2.rotasdk2;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

public class ArquivosParaEnviar extends ContentProvider {
    static final String PASTA = "enviar";
    private static final String AUTORIDADE = "br.com.grupodk2.rotasdk2.arquivos";

    static Uri endereco(String nome) {
        return new Uri.Builder().scheme("content").authority(AUTORIDADE).appendPath(nome).build();
    }

    private File arquivo(Uri u) throws FileNotFoundException {
        String nome = u.getLastPathSegment();
        if (nome == null || !nome.equals(Principal.nomeSeguro(nome))) throw new FileNotFoundException();
        File f = new File(new File(getContext().getCacheDir(), PASTA), nome);
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException {
        if (!"r".equals(modo)) throw new SecurityException("só leitura");
        return ParcelFileDescriptor.open(arquivo(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri u, String[] colunas, String sel, String[] args, String ordem) {
        try {
            File f = arquivo(u);
            MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
            c.addRow(new Object[]{f.getName(), f.length()});
            return c;
        } catch (FileNotFoundException e) {
            return null;
        }
    }

    @Override
    public String getType(Uri u) {
        String n = u.getLastPathSegment() == null ? "" : u.getLastPathSegment().toLowerCase();
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }

    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
