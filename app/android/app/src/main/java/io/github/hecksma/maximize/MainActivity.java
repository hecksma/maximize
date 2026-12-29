package io.github.hecksma.maximize;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.ServerPath;
import java.io.File;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Eigene Zusätze müssen vor dem Start der Brücke angemeldet sein
        registerPlugin(GeraetPlugin.class);
        registerPlugin(SpeicherPlugin.class);
        registerPlugin(SprachePlugin.class);
        registerPlugin(UpdatePlugin.class);
        // Heruntergeladene Fassung des Web-Teils benutzen, wenn es eine neuere als die mitgelieferte gibt
        File web = new WebFassung(this).beimStart();
        if (web != null) bridgeBuilder.setServerPath(new ServerPath(ServerPath.PathType.BASE_PATH, web.getPath()));
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
