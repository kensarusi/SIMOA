"""Export only the original simulator's public scenario, without a database or accounts."""
from datetime import datetime, timezone
import json
from pathlib import Path
from demo_invernadero import DEVICES_SPEC, SENSORS_SPEC, ZONES_CONFIG, demo_alerts, demo_series


def scenario():
    now = datetime.now(timezone.utc).replace(microsecond=0)
    history = {
        sensor: [
            [int((now - p["fecha_hora"]).total_seconds()), p["temperatura"], p["humedad"], p["presion"], p["out"]]
            for p in reversed(points)
        ] for sensor, points in demo_series(now, 30)
    }
    return dict(zones=ZONES_CONFIG, devices=DEVICES_SPEC, sensors=SENSORS_SPEC,
                alerts=demo_alerts("Administrador", "Técnico", "Supervisor"), history=history)


if __name__ == "__main__":
    target = Path(__file__).resolve().parents[1] / "dist-demo" / "escenario.json"
    target.write_text(json.dumps(scenario(), ensure_ascii=False, separators=(",", ":")), encoding="utf8")
