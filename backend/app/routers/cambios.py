from typing import Any

from fastapi import APIRouter, Depends

from ..database import db_cursor
from ..dependencies import get_tenant_context
from ..services.tenant_service import TenantContext

router = APIRouter(prefix="/api/cambios", tags=["Sincronización de datos"])


@router.get("", summary="Consulta las versiones del inventario y de las mediciones")
def list_revisions(
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, str]:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT recurso, version FROM revisiones_datos
            WHERE recurso <> 'alertas' OR %s IN ('Administrador', 'Operador')
            """,
            (ctx.rol,),
        )
        versions = {row["recurso"]: str(row["version"]) for row in cursor.fetchall()}
        sim_filter = "" if ctx.include_simulated else " AND es_simulado = 0"
        cursor.execute(
            f"SELECT COALESCE(MAX(id_medicion), 0) AS id FROM mediciones WHERE organizacion_id = %s{sim_filter}",
            (ctx.organizacion_id,),
        )
        versions["mediciones"] = str(cursor.fetchone()["id"])
    return versions
