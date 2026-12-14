import { CustomSelect } from '../common/CustomSelect';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  Copy,
  Cpu,
  History,
  KeyRound,
  LifeBuoy,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { buildJsonAuthHeaders } from '../../services/authService';

interface OrganizacionItem {
  organizacion_id: string;
  nombre: string;
  nit_identificacion?: string | null;
  correo_contacto?: string | null;
  estado: 'ACTIVA' | 'SUSPENDIDA' | 'PRUEBA' | 'CANCELADA';
  es_demo: number | boolean;
  plan?: string | null;
  licencia_estado?: string | null;
  licencia_fin?: string | null;
  total_invernaderos?: number;
  total_usuarios?: number;
}

interface SoporteItem {
  id_sesion: string;
  organizacion_id: string;
  organizacion_nombre?: string;
  admin_nombre?: string;
  motivo: string;
  recursos_autorizados: string;
  estado: string;
  inicia_en?: string;
  expira_en?: string;
}

interface AuditItem {
  id_auditoria: number;
  accion: string;
  recurso: string;
  organizacion_id?: string | null;
  usuario_correo?: string | null;
  fecha_hora: string;
}

interface HardwareCatalogItem {
  id_catalogo?: number;
  tipo: string;
  modelo: string;
  fabricante?: string | null;
  protocolo?: string | null;
  especificaciones_tecnicas?: string | null;
}

interface SuperadminPlatformViewProps {
  onNotify: (msg: string, type?: 'success' | 'alert') => void;
}

export const SuperadminPlatformView: React.FC<SuperadminPlatformViewProps> = ({ onNotify }) => {
  const [section, setSection] = useState<'orgs' | 'support' | 'audit' | 'catalog'>('orgs');
  const [loading, setLoading] = useState<boolean>(true);
  const [orgs, setOrgs] = useState<OrganizacionItem[]>([]);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [supportSessions, setSupportSessions] = useState<SoporteItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [catalog, setCatalog] = useState<HardwareCatalogItem[]>([]);

  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [form, setForm] = useState({
    nombre: '',
    nit_identificacion: '',
    correo_contacto: '',
    plan: 'BASICO' as 'BASICO' | 'ESTANDAR' | 'EMPRESARIAL' | 'DEMO',
    admin_nombre: '',
    admin_correo: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [orgRes, healthRes, supRes, audRes, catRes] = await Promise.all([
        fetch('/api/plataforma/organizaciones', { credentials: 'include' }),
        fetch('/api/plataforma/estado-servicio', { credentials: 'include' }),
        fetch('/api/plataforma/soporte', { credentials: 'include' }),
        fetch('/api/plataforma/auditoria?limit=30', { credentials: 'include' }),
        fetch('/api/plataforma/catalogo-hardware', { credentials: 'include' }),
      ]);
      if (orgRes.ok) {
        const d = await orgRes.json();
        setOrgs(Array.isArray(d.items) ? d.items : []);
      }
      if (healthRes.ok) {
        setHealth(await healthRes.json());
      }
      if (supRes.ok) {
        const d = await supRes.json();
        setSupportSessions(Array.isArray(d.items) ? d.items : []);
      }
      if (audRes.ok) {
        const d = await audRes.json();
        setAuditLogs(Array.isArray(d.items) ? d.items : []);
      }
      if (catRes.ok) {
        const d = await catRes.json();
        setCatalog(Array.isArray(d.items) ? d.items : []);
      }
    } catch {
      onNotify('No se pudo cargar la información de la plataforma.', 'alert');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggleOrgStatus = async (org: OrganizacionItem) => {
    const nextEstado = org.estado === 'ACTIVA' ? 'SUSPENDIDA' : 'ACTIVA';
    try {
      const res = await fetch(`/api/plataforma/organizaciones/${org.organizacion_id}/estado`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildJsonAuthHeaders(),
        body: JSON.stringify({ estado: nextEstado }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'No se pudo actualizar el estado.');
      }
      onNotify(`Organización ${org.nombre} actualizada a ${nextEstado}.`);
      void loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error actualizando organización.', 'alert');
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch('/api/plataforma/organizaciones', {
        method: 'POST',
        credentials: 'include',
        headers: buildJsonAuthHeaders(),
        body: JSON.stringify({
          nombre: form.nombre.trim(),
          nit_identificacion: form.nit_identificacion.trim() || null,
          correo_contacto: form.correo_contacto.trim() || form.admin_correo.trim(),
          plan: form.plan,
          admin_nombre: form.admin_nombre.trim(),
          admin_correo: form.admin_correo.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'No se pudo registrar la organización.');
      }
      setCreatedToken(data.activation_token || null);
      onNotify('Organización y propietario registrados correctamente.');
      setForm({
        nombre: '',
        nit_identificacion: '',
        correo_contacto: '',
        plan: 'BASICO',
        admin_nombre: '',
        admin_correo: '',
      });
      void loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error creando organización.', 'alert');
    } finally {
      setCreating(false);
    }
  };

  const handleCloseSupport = async (idSesion: string) => {
    try {
      const res = await fetch(`/api/plataforma/soporte/${idSesion}/finalizar`, {
        method: 'POST',
        credentials: 'include',
        headers: buildJsonAuthHeaders(),
      });
      if (!res.ok) throw new Error('No se pudo finalizar la sesión de soporte.');
      onNotify('Sesión de soporte finalizada.');
      void loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error cerrando sesión de soporte.', 'alert');
    }
  };

  const activeOrgsCount = orgs.filter((o) => o.estado === 'ACTIVA').length;
  const activeSupportCount = supportSessions.filter((s) => s.estado === 'ACTIVA').length;

  return (
    <div className="space-y-6">
      {/* Banner de aislamiento */}
      <div className="rounded-2xl border border-[#C8E6C9] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[#E8F5E9] dark:bg-[#24372C] text-[#164734] dark:text-[#A8C58F]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0D3B1E] dark:text-[#EDF2E9]">
              Consola de Proveedora de Software · SIMOA
            </h2>
            <p className="text-xs text-[#4F5D56] dark:text-[#B4C5B9] mt-0.5">
              Entorno independiente para administrar organizaciones clientes, licencias, salud del servicio y sesiones de soporte autorizadas. Por privacidad comercial, los datos operativos de los invernaderos solo son visibles con autorización temporal del propietario.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D5DDD0] dark:border-[#35483C] text-xs font-semibold text-[#164734] dark:text-[#EDF2E9] hover:bg-[#F2F8F4] dark:hover:bg-[#24372C] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatedToken(null);
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#164734] hover:bg-[#1E5E45] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nueva organización
          </button>
        </div>
      </div>

      {/* KPIs de Plataforma */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] p-4">
          <div className="flex items-center justify-between text-xs text-[#4F5D56] dark:text-[#B4C5B9]">
            <span>Organizaciones</span>
            <Building2 className="w-4 h-4 text-[#164734] dark:text-[#A8C58F]" />
          </div>
          <p className="text-2xl font-bold text-[#0D3B1E] dark:text-[#EDF2E9] mt-2">{orgs.length}</p>
          <p className="text-[11px] text-[#4F5D56] dark:text-[#B4C5B9] mt-0.5">{activeOrgsCount} activas</p>
        </div>

        <div className="rounded-2xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] p-4">
          <div className="flex items-center justify-between text-xs text-[#4F5D56] dark:text-[#B4C5B9]">
            <span>Estado del servicio</span>
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-2">
            {health?.backend === 'ok' || health?.status === 'ok' ? 'Operativo' : 'Verificando'}
          </p>
          <p className="text-[11px] text-[#4F5D56] dark:text-[#B4C5B9] mt-0.5">
            MySQL y mensajería en línea
          </p>
        </div>

        <div className="rounded-2xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] p-4">
          <div className="flex items-center justify-between text-xs text-[#4F5D56] dark:text-[#B4C5B9]">
            <span>Soporte autorizado</span>
            <LifeBuoy className="w-4 h-4 text-[#164734] dark:text-[#A8C58F]" />
          </div>
          <p className="text-2xl font-bold text-[#0D3B1E] dark:text-[#EDF2E9] mt-2">{activeSupportCount}</p>
          <p className="text-[11px] text-[#4F5D56] dark:text-[#B4C5B9] mt-0.5">Sesiones activas ahora</p>
        </div>

        <div className="rounded-2xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] p-4">
          <div className="flex items-center justify-between text-xs text-[#4F5D56] dark:text-[#B4C5B9]">
            <span>Catálogo hardware</span>
            <Cpu className="w-4 h-4 text-[#164734] dark:text-[#A8C58F]" />
          </div>
          <p className="text-2xl font-bold text-[#0D3B1E] dark:text-[#EDF2E9] mt-2">{catalog.length}</p>
          <p className="text-[11px] text-[#4F5D56] dark:text-[#B4C5B9] mt-0.5">Modelos homologados</p>
        </div>
      </div>

      {/* Sub-navegación */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'orgs', label: 'Organizaciones y Licencias', icon: <Building2 className="w-3.5 h-3.5" /> },
          { id: 'support', label: 'Sesiones de Soporte', icon: <LifeBuoy className="w-3.5 h-3.5" /> },
          { id: 'audit', label: 'Auditoría', icon: <History className="w-3.5 h-3.5" /> },
          { id: 'catalog', label: 'Catálogo Técnico', icon: <Cpu className="w-3.5 h-3.5" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id as typeof section)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              section === tab.id
                ? 'bg-[#164734] text-white'
                : 'bg-white dark:bg-[#1D2B23] text-[#26332D] dark:text-[#EDF2E9] border border-[#D5DDD0] dark:border-[#35483C]'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Contenido de sección */}
      {section === 'orgs' && (
        <div className="rounded-2xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] overflow-hidden">
          <div className="overflow-x-auto">
            <table role="table" className="simoa-records w-full text-left text-xs">
              <thead role="rowgroup" className="bg-[#F2F8F4] dark:bg-[#24372C] text-[#4F5D56] dark:text-[#B4C5B9] uppercase text-[11px]">
                <tr role="row">
                  <th scope="col" role="columnheader" className="px-4 py-3">Organización</th>
                  <th scope="col" role="columnheader" className="px-4 py-3">Plan</th>
                  <th scope="col" role="columnheader" className="px-4 py-3">Invernaderos / Usuarios</th>
                  <th scope="col" role="columnheader" className="px-4 py-3">Estado</th>
                  <th scope="col" role="columnheader" className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-[#E5ECE2] dark:divide-[#2D3E33]">
                {orgs.map((org) => (
                  <tr role="row" key={org.organizacion_id}>
                    <td role="cell" data-label="Organización" className="px-4 py-3">
                      <div className="font-semibold text-[#0D3B1E] dark:text-[#EDF2E9] flex items-center gap-2">
                        {org.nombre}
                        {Boolean(org.es_demo) && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            DEMO
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#4F5D56] dark:text-[#B4C5B9]">
                        {org.correo_contacto || org.organizacion_id}
                      </div>
                    </td>
                    <td role="cell" data-label="Plan" className="px-4 py-3 font-medium text-[#26332D] dark:text-[#EDF2E9]">
                      {org.plan || 'BASICO'}
                    </td>
                    <td role="cell" data-label="Invernaderos / Usuarios" className="px-4 py-3 text-[#4F5D56] dark:text-[#B4C5B9]">
                      {org.total_invernaderos ?? 0} invernaderos · {org.total_usuarios ?? 0} cuentas
                    </td>
                    <td role="cell" data-label="Estado" className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          org.estado === 'ACTIVA'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                        }`}
                      >
                        {org.estado === 'ACTIVA' ? <CheckCircle2 className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                        {org.estado}
                      </span>
                    </td>
                    <td role="cell" data-label="Acciones" className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleToggleOrgStatus(org)}
                        className="px-3 py-1.5 rounded-lg border border-[#D5DDD0] dark:border-[#35483C] text-[11px] font-semibold hover:bg-[#F2F8F4] dark:hover:bg-[#24372C] cursor-pointer"
                      >
                        {org.estado === 'ACTIVA' ? 'Suspender' : 'Activar'}
                      </button>
                    </td>
                  </tr>
                ))}
                {orgs.length === 0 && (
                  <tr role="row">
                    <td colSpan={5} className="px-4 py-8 text-center text-[#4F5D56] dark:text-[#B4C5B9]">
                      {loading ? 'Cargando organizaciones...' : 'No hay organizaciones registradas.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'support' && (
        <div className="rounded-2xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] p-4 space-y-3">
          {supportSessions.length === 0 ? (
            <p className="text-xs text-center py-6 text-[#4F5D56] dark:text-[#B4C5B9]">
              No hay solicitudes o sesiones de soporte registradas.
            </p>
          ) : (
            supportSessions.map((s) => (
              <div key={s.id_sesion} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border border-[#E5ECE2] dark:border-[#2D3E33]">
                <div>
                  <p className="text-xs font-semibold text-[#0D3B1E] dark:text-[#EDF2E9]">
                    {s.organizacion_nombre || s.organizacion_id} · <span className="font-mono">{s.estado}</span>
                  </p>
                  <p className="text-[11px] text-[#4F5D56] dark:text-[#B4C5B9]">{s.motivo}</p>
                </div>
                {s.estado === 'ACTIVA' && (
                  <button
                    type="button"
                    onClick={() => void handleCloseSupport(s.id_sesion)}
                    className="px-3 py-1.5 rounded-lg bg-[#164734] text-white text-xs font-semibold cursor-pointer"
                  >
                    Finalizar sesión
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {section === 'audit' && (
        <div className="rounded-2xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] p-4 space-y-2">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-center py-6 text-[#4F5D56] dark:text-[#B4C5B9]">Sin eventos de auditoría todavía.</p>
          ) : (
            auditLogs.map((a) => (
              <div key={a.id_auditoria} className="flex items-center justify-between text-xs py-2 border-b last:border-0 border-[#E5ECE2] dark:border-[#2D3E33]">
                <div>
                  <span className="font-semibold text-[#0D3B1E] dark:text-[#EDF2E9]">{a.accion}</span>
                  <span className="text-[#4F5D56] dark:text-[#B4C5B9] ml-2">{a.recurso}</span>
                </div>
                <span className="text-[11px] text-[#4F5D56] dark:text-[#B4C5B9] font-mono">{a.fecha_hora}</span>
              </div>
            ))
          )}
        </div>
      )}

      {section === 'catalog' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {catalog.map((item, idx) => (
            <div key={item.id_catalogo || idx} className="rounded-2xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0D3B1E] dark:text-[#EDF2E9]">{item.modelo}</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#E8F5E9] dark:bg-[#24372C] text-[#164734] dark:text-[#A8C58F]">
                  {item.tipo}
                </span>
              </div>
              <p className="text-[11px] text-[#4F5D56] dark:text-[#B4C5B9] mt-1">
                {item.fabricante || 'Estándar'} · {item.protocolo || 'MQTT'}
              </p>
              {item.especificaciones_tecnicas && (
                <p className="text-xs text-[#26332D] dark:text-[#EDF2E9] mt-2">{item.especificaciones_tecnicas}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Crear Organización */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1D2B23] border border-[#D5DDD0] dark:border-[#35483C] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0D3B1E] dark:text-[#EDF2E9]">
                Registrar nueva organización cliente
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg hover:bg-[#F2F8F4] dark:hover:bg-[#24372C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdToken ? (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-700 text-xs space-y-2">
                  <p className="font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4" />
                    Token único de activación generado para el propietario
                  </p>
                  <code className="block p-2 rounded bg-white dark:bg-[#141D19] break-all text-[11px]">{createdToken}</code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(createdToken);
                      onNotify('Token copiado al portapapeles.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#164734] text-white font-semibold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copiar token
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="w-full py-2 rounded-xl border border-[#D5DDD0] dark:border-[#35483C] text-xs font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleCreateOrg(e)} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Nombre de la organización / finca *</label>
                  <input
                    required
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D5DDD0] dark:border-[#35483C] bg-transparent"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">NIT / Identificación</label>
                    <input
                      value={form.nit_identificacion}
                      onChange={(e) => setForm({ ...form, nit_identificacion: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D5DDD0] dark:border-[#35483C] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Plan</label>
                    <CustomSelect
                      value={form.plan}
                      onChange={(e) => setForm({ ...form, plan: e.target.value as typeof form.plan })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D5DDD0] dark:border-[#35483C] bg-white dark:bg-[#1D2B23]"
                    >
                      <option value="BASICO">Básico</option>
                      <option value="ESTANDAR">Estándar</option>
                      <option value="EMPRESARIAL">Empresarial</option>
                      <option value="DEMO">Demo</option>
                    </CustomSelect>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Nombre del propietario *</label>
                    <input
                      required
                      value={form.admin_nombre}
                      onChange={(e) => setForm({ ...form, admin_nombre: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D5DDD0] dark:border-[#35483C] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Correo del propietario *</label>
                    <input
                      required
                      type="email"
                      value={form.admin_correo}
                      onChange={(e) => setForm({ ...form, admin_correo: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D5DDD0] dark:border-[#35483C] bg-transparent"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 rounded-xl border border-[#D5DDD0] dark:border-[#35483C] font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="px-4 py-2 rounded-xl bg-[#164734] text-white font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {creating ? 'Registrando...' : 'Crear organización'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
