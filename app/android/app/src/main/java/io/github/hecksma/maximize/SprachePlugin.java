package io.github.hecksma.maximize;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Spracherkennung des Handys für „Aufgaben eingeben". Die Webseite in der App hat darauf keinen Zugriff.
 * Android hört nach jeder Sprechpause auf. Damit man in Ruhe weiterreden kann, startet hier gleich der nächste
 * Abschnitt. Schluss ist erst, wenn in einem Abschnitt nichts mehr gesagt wird oder die App stoppt.
 */
@CapacitorPlugin(name = "Sprache", permissions = @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mikrofon"))
public class SprachePlugin extends Plugin {

    private SpeechRecognizer erkenner; // nur im Haupt-Thread benutzen
    private String zuletzt = "";       // bisher erkannter Text des laufenden Abschnitts

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mikrofon") == PermissionState.GRANTED) beginnen(call);
        else requestPermissionForAlias("mikrofon", call, "nachErlaubnis");
    }

    @PermissionCallback
    private void nachErlaubnis(PluginCall call) {
        if (getPermissionState("mikrofon") == PermissionState.GRANTED) beginnen(call);
        else call.reject("Kein Zugriff auf das Mikrofon", "erlaubnis");
    }

    private void beginnen(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            schliessen();
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                call.reject("Keine Spracherkennung auf diesem Handy", "fehlt");
                return;
            }
            try {
                abschnitt();
                call.resolve();
            } catch (RuntimeException e) {
                schliessen();
                call.reject("Die Spracherkennung konnte nicht starten", "fehler", e);
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            schliessen();
            call.resolve();
        });
    }

    // Im Hintergrund nie weiter zuhören
    @Override
    protected void handleOnPause() {
        if (erkenner != null) ende("pause");
    }

    @Override
    protected void handleOnDestroy() {
        schliessen();
    }

    private void abschnitt() {
        schliessen();
        zuletzt = "";
        SpeechRecognizer neu = SpeechRecognizer.createSpeechRecognizer(getContext());
        erkenner = neu;
        neu.setRecognitionListener(new Zuhoerer(neu));
        neu.startListening(
            new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE")
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                // Längere Denkpausen erlauben. Nicht jede Spracherkennung hält sich daran.
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 3000L)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 3000L)
        );
    }

    private void schliessen() {
        if (erkenner == null) return;
        SpeechRecognizer alt = erkenner;
        erkenner = null; // zuerst, damit späte Meldungen des alten Abschnitts ignoriert werden
        alt.destroy();
    }

    private void ende(String grund) {
        schliessen();
        notifyListeners("ende", new JSObject().put("grund", grund));
    }

    private void melde(String text, boolean fertig) {
        notifyListeners("text", new JSObject().put("text", text).put("fertig", fertig));
    }

    private static String text(Bundle b) {
        ArrayList<String> liste = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return liste == null || liste.isEmpty() || liste.get(0) == null ? "" : liste.get(0).trim();
    }

    // Abschnitt abschließen: Wurde etwas gesagt, geht es weiter, sonst ist Schluss
    private void weiter(String text) {
        if (text.isEmpty()) {
            ende("stille");
            return;
        }
        melde(text, true);
        try {
            abschnitt();
        } catch (RuntimeException e) {
            ende("fehler");
        }
    }

    private class Zuhoerer implements RecognitionListener {

        private final SpeechRecognizer meiner;

        Zuhoerer(SpeechRecognizer meiner) {
            this.meiner = meiner;
        }

        @Override
        public void onPartialResults(Bundle b) {
            String t = text(b);
            if (meiner != erkenner || t.isEmpty()) return;
            zuletzt = t;
            melde(t, false);
        }

        @Override
        public void onResults(Bundle b) {
            if (meiner != erkenner) return;
            String t = text(b);
            weiter(t.isEmpty() ? zuletzt : t);
        }

        @Override
        public void onError(int fehler) {
            if (meiner != erkenner) return;
            switch (fehler) {
                case SpeechRecognizer.ERROR_NO_MATCH:
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                    weiter(zuletzt);
                    break;
                case SpeechRecognizer.ERROR_NETWORK:
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                    ende("netz");
                    break;
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                    ende("erlaubnis");
                    break;
                default:
                    ende("fehler");
            }
        }

        @Override
        public void onReadyForSpeech(Bundle b) {}

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float db) {}

        @Override
        public void onBufferReceived(byte[] b) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onEvent(int typ, Bundle b) {}
    }
}
