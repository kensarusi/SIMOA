import { CustomSelect } from '../common/CustomSelect';
import { RecordDialog } from '../common/RecordDialog';
import { ResponsiveFilters } from '../common/ResponsiveFilters';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Edit3,
  Power,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
} from 'lucide-react';
import { UserRole } from '../../types/iot';
import { useDebounce } from '../../hooks/useDebounce';
import {
  BackendRole,
  BackendUserProfile,
  BackendUserStatus,
  createUserAccount,
  fetchUsers,
  updateUserAccount,
  updateUserRole,
  updateUserStatus,
} from '../../services/authService';
import { SkeletonBox } from '../common/SkeletonLoader';
import { formatToBogotaDateTime } from '../../utils/dateFormatter';
import { ModuleHeader, StatKpiCard } from '../common/ConsolePrimitives';

interface UserManagementViewProps {
  currentUserRole: UserRole;
  currentUserEmail: string;
  onNotify?: (msg: string, type?: 'success' | 'alert') => void;
}

const ROLE_OPTIONS: BackendRole[] = ['Administrador', 'Operador'];

function formatRoleLabel(rol: BackendRole): string {
  return rol;
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  currentUserRole,
  currentUserEmail,
  onNotify,
}) => {
  const isAdmin = currentUserRole === 'admin';
  const requestRef = useRef(0);

  const [users, setUsers] = useState<BackendUserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'alert'; text: string } | null>(null);

  // Filtros
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modal Crear / Editar
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<BackendUserProfile | null>(null);
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [rol, setRol] = useState<BackendRole>('Operador');
  const [estado, setEstado] = useState<BackendUserStatus>('activo');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Estado por fila para operaciones inline (cambio de rol / estado)
  const [busyUserId, setBusyUserId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    const reqId = ++requestRef.current;
    setLoading(true);
    setError('');
    try {
      const data = await fetchUsers();
      if (reqId === requestRef.current) {
        setUsers(data);
      }
    } catch (err: any) {
      if (reqId === requestRef.current) {
        setError(err?.message || 'No fue posible consultar el catálogo de usuarios.');
      }
    } finally {
      if (reqId === requestRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadUsers();
    } else {
      setLoading(false);
      setError('Acceso restringido exclusivamente al perfil Administrador.');
    }
    return () => {
      requestRef.current += 1;
    };
  }, [isAdmin, loadUsers]);

  const stats = useMemo(() => {
    const total = users.length;
    const activos = users.filter((u) => u.estado === 'activo').length;
    const inactivos = total - activos;
    const activeAdmins = users.filter((u) => u.rol === 'Administrador' && u.estado === 'activo').length;
    return { total, activos, inactivos, activeAdmins };
  }, [users]);

  const isEditingLastActiveAdmin = Boolean(
    editingUser &&
      editingUser.rol === 'Administrador' &&
      editingUser.estado === 'activo' &&
      stats.activeAdmins <= 1
  );

  const filteredUsers = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.rol !== roleFilter) return false;
      if (statusFilter !== 'ALL' && u.estado !== statusFilter) return false;
      if (q && !u.nombre.toLowerCase().includes(q) && !u.correo.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [users, debouncedSearch, roleFilter, statusFilter]);

  const showFeedback = (text: string, type: 'success' | 'alert' = 'success') => {
    setActionBanner({ type, text });
    onNotify?.(text, type);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setNombre('');
    setCorreo('');
    setPassword('');
    setRol('Operador');
    setEstado('activo');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (user: BackendUserProfile) => {
    setEditingUser(user);
    setNombre(user.nombre);
    setCorreo(user.correo);
    setPassword('');
    setRol(user.rol);
    setEstado(user.estado);
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanNombre = nombre.trim();
    const cleanCorreo = correo.trim().toLowerCase();

    if (cleanNombre.length < 2) {
      setFormError('El nombre completo debe tener al menos 2 caracteres.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanCorreo)) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }
    if (!editingUser && password.length < 8) {
      setFormError('La contraseña inicial es obligatoria y debe tener al menos 8 caracteres.');
      return;
    }
    if (editingUser && password && password.length < 8) {
      setFormError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        await updateUserAccount(editingUser.id_usuario, {
          nombre: cleanNombre,
          correo: cleanCorreo,
          rol,
          estado,
          ...(password ? { password } : {}),
        });
        showFeedback(`Usuario "${cleanNombre}" actualizado correctamente.`, 'success');
      } else {
        await createUserAccount({
          nombre: cleanNombre,
          correo: cleanCorreo,
          password,
          rol,
          estado,
        });
        showFeedback(`Usuario "${cleanNombre}" registrado correctamente.`, 'success');
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err: any) {
      setFormError(err?.message || 'No se pudo guardar el usuario.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickRoleChange = async (user: BackendUserProfile, nextRole: BackendRole) => {
    if (user.rol === nextRole) return;
    setBusyUserId(user.id_usuario);
    setActionBanner(null);
    try {
      await updateUserRole(user.id_usuario, nextRole);
      showFeedback(`Rol de "${user.nombre}" actualizado a ${formatRoleLabel(nextRole)}.`, 'success');
      await loadUsers();
    } catch (err: any) {
      showFeedback(err?.message || 'No fue posible actualizar el rol del usuario.', 'alert');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleStatus = async (user: BackendUserProfile) => {
    const nextStatus: BackendUserStatus = user.estado === 'activo' ? 'inactivo' : 'activo';
    const actionVerb = nextStatus === 'activo' ? 'activar' : 'desactivar';
    if (typeof window !== 'undefined' && !window.confirm(`¿Deseas ${actionVerb} la cuenta de ${user.nombre} (${user.correo})?`)) {
      return;
    }
    setBusyUserId(user.id_usuario);
    setActionBanner(null);
    try {
      await updateUserStatus(user.id_usuario, nextStatus);
      showFeedback(
        `Cuenta de "${user.nombre}" ${nextStatus === 'activo' ? 'activada' : 'desactivada'} correctamente.`,
        'success'
      );
      await loadUsers();
    } catch (err: any) {
      showFeedback(err?.message || 'No fue posible cambiar el estado de la cuenta.', 'alert');
    } finally {
      setBusyUserId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-8 bg-sheet-white border border-garden-border rounded-[20px] text-center space-y-3">
        <ShieldCheck className="w-8 h-8 text-console-danger mx-auto" />
        <h2 className="text-lg font-semibold text-bark">Acceso Restringido</h2>
        <p className="text-sm text-slate">
          La administración de cuentas y roles está reservada exclusivamente al perfil Administrador.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      <ModuleHeader
        eyebrow="Control de acceso"
        title="Gestión de Usuarios"
        description="Administra las cuentas del invernadero, sus perfiles de acceso y su estado operativo."
        icon={<ShieldCheck className="w-5 h-5" />}
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadUsers()}
              disabled={loading}
              className="simoa-btn-secondary px-4 py-2 text-xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="simoa-btn-primary px-5 py-2 text-xs cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Registrar usuario</span>
            </button>
          </>
        }
      />

      {/* KPIs */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SkeletonBox className="h-24" rounded="rounded-[20px]" />
          <SkeletonBox className="h-24" rounded="rounded-[20px]" />
          <SkeletonBox className="h-24" rounded="rounded-[20px]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatKpiCard
            label="Total de usuarios"
            value={stats.total}
            subtitle="Cuentas registradas en SIMOA"
            icon={<Users className="w-5 h-5" />}
            tone="forest"
          />
          <StatKpiCard
            label="Cuentas activas"
            value={stats.activos}
            subtitle="Con acceso habilitado"
            badgeText="Activas"
            icon={<CheckCircle2 className="w-5 h-5" />}
            tone="connectivity"
          />
          <StatKpiCard
            label="Cuentas inactivas"
            value={stats.inactivos}
            subtitle="Acceso suspendido"
            icon={<Power className="w-5 h-5" />}
            tone={stats.inactivos > 0 ? 'danger' : 'neutral'}
          />
        </div>
      )}

      {/* Banner de feedback */}
      {actionBanner && (
        <div
          className={`p-3.5 rounded-[14px] border text-xs font-medium flex items-center justify-between gap-3 ${
            actionBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="p-1 rounded-full hover:bg-black/5 cursor-pointer"
            aria-label="Cerrar mensaje"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Buscador y Filtros */}
      <ResponsiveFilters>
        <div className="steep-card p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre o correo electrónico..."
              className="apple-pill-input w-full pl-10 pr-4 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CustomSelect
              aria-label="Filtrar por rol"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="apple-pill-select px-3.5 py-2 text-xs font-medium"
            >
              <option value="ALL">Todos los roles</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {formatRoleLabel(r)}
                </option>
              ))}
            </CustomSelect>

            <CustomSelect
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="apple-pill-select px-3.5 py-2 text-xs font-medium"
            >
              <option value="ALL">Todos los estados</option>
              <option value="activo">Activos</option>
              <option value="inactivo">Inactivos</option>
            </CustomSelect>
          </div>
        </div>
      </ResponsiveFilters>

      {/* Contenido principal: Skeleton / Error / Vacío / Tabla */}
      {loading ? (
        <div className="steep-card p-6 space-y-3">
          <SkeletonBox className="h-10 w-full" rounded="rounded-xl" />
          <SkeletonBox className="h-12 w-full" rounded="rounded-xl" />
          <SkeletonBox className="h-12 w-full" rounded="rounded-xl" />
          <SkeletonBox className="h-12 w-full" rounded="rounded-xl" />
        </div>
      ) : error ? (
        <div className="steep-card p-8 text-center space-y-3 border-rose-200 bg-rose-50/40">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <h3 className="text-sm font-semibold text-bark">Error al conectar con el servidor</h3>
          <p className="text-xs text-slate max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="apple-blue-pill px-5 py-2 text-xs font-semibold cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="steep-card p-10 text-center space-y-2">
          <Users className="w-8 h-8 text-slate mx-auto opacity-60" />
          <h3 className="text-sm font-semibold text-bark">No hay usuarios que coincidan</h3>
          <p className="text-xs text-slate">
            Ajusta los filtros de búsqueda o registra un nuevo usuario para la plataforma.
          </p>
        </div>
      ) : (
        <div className="steep-card overflow-hidden">
          <div className="overflow-x-auto">
            <table role="table" className="simoa-records w-full text-left border-collapse text-xs">
              <thead role="rowgroup">
                <tr role="row" className="bg-garden-mint/50 border-b border-garden-border text-bark uppercase tracking-wider text-[11px]">
                  <th scope="col" role="columnheader" className="py-3.5 px-4 font-semibold">Usuario</th>
                  <th scope="col" role="columnheader" className="py-3.5 px-4 font-semibold">Correo</th>
                  <th scope="col" role="columnheader" className="py-3.5 px-4 font-semibold">Rol Asignado</th>
                  <th scope="col" role="columnheader" className="py-3.5 px-4 font-semibold">Estado</th>
                  <th scope="col" role="columnheader" className="py-3.5 px-4 font-semibold hidden lg:table-cell">Actualización</th>
                  <th scope="col" role="columnheader" className="py-3.5 px-4 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-garden-border/60">
                {filteredUsers.map((u) => {
                  const isBusy = busyUserId === u.id_usuario;
                  const isSelf = u.correo.toLowerCase() === currentUserEmail.toLowerCase();
                  const isLastActiveAdmin =
                    u.rol === 'Administrador' && u.estado === 'activo' && stats.activeAdmins <= 1;
                  return (
                    <tr role="row" key={u.id_usuario} className="hover:bg-garden-mint/25 transition-colors">
                      <td data-label="Usuario" role="cell" className="py-3.5 px-4">
                        <div className="font-semibold text-bark flex items-center gap-2 flex-wrap">
                          <span>{u.nombre}</span>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Tu sesión
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate font-mono">ID #{u.id_usuario}</span>
                      </td>
                      <td data-label="Correo" role="cell" className="py-3.5 px-4 font-mono text-slate">{u.correo}</td>
                      <td data-label="Rol Asignado" role="cell" className="py-3.5 px-4">
                        <CustomSelect
                          aria-label={`Cambiar rol de ${u.nombre}`}
                          value={u.rol}
                          disabled={isBusy || isLastActiveAdmin}
                          title={
                            isLastActiveAdmin
                              ? 'Protegido: no puedes cambiar el rol del último administrador activo.'
                              : undefined
                          }
                          onChange={(e) => void handleQuickRoleChange(u, e.target.value as BackendRole)}
                          className="apple-pill-select px-2.5 py-1 text-xs font-medium bg-white"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {formatRoleLabel(r)}
                            </option>
                          ))}
                        </CustomSelect>
                        {isLastActiveAdmin && (
                          <span className="block text-[10px] text-amber-800 mt-1 font-medium">
                            Último administrador activo protegido
                          </span>
                        )}
                      </td>
                      <td data-label="Estado" role="cell" className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            u.estado === 'activo'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.estado === 'activo' ? 'bg-emerald-600' : 'bg-rose-600'
                            }`}
                          />
                          {u.estado === 'activo' ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td data-label="Actualización" role="cell" className="py-3.5 px-4 text-slate hidden lg:table-cell">
                        {u.fecha_actualizacion ? formatToBogotaDateTime(u.fecha_actualizacion) : '—'}
                      </td>
                      <td data-label="Acciones" role="cell" className="py-3.5 px-4 text-right">
                        <div className="simoa-row-actions-grid">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            disabled={isBusy}
                            className="simoa-action-btn w-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 shrink-0" />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(u)}
                            disabled={isBusy || isLastActiveAdmin}
                            title={
                              isLastActiveAdmin
                                ? 'Protegido: no es posible desactivar al último administrador activo del sistema.'
                                : undefined
                            }
                            className={`simoa-action-btn w-full border cursor-pointer ${
                              u.estado === 'activo'
                                ? 'border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100'
                                : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <Power className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{u.estado === 'activo' ? 'Desactivar' : 'Activar'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de Registro / Edición de Usuario */}
      {modalOpen && (
        <RecordDialog titleId="users-form-title" onDismiss={() => setModalOpen(false)}>
          <div className="w-full max-w-lg bg-white text-bark rounded-2xl border border-garden-border shadow-xl overflow-hidden">
            <div className="px-6 py-4 bg-garden-mint/40 dark:bg-[#283A30] border-b border-garden-border flex items-center justify-between">
              <div>
                <h2 id="users-form-title" className="text-base font-bold text-bark">
                  {editingUser ? 'Editar Usuario' : 'Registrar Nuevo Usuario'}
                </h2>
                <p className="text-xs text-slate">
                  {editingUser
                    ? `Actualizando cuenta #${editingUser.id_usuario}`
                    : 'Asigna un rol y una contraseña inicial.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-full hover:bg-garden-mint text-slate cursor-pointer"
                aria-label="Cerrar formulario"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="users-name" className="block font-semibold text-bark mb-1.5">Nombre Completo *</label>
                <input id="users-name"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. María Fernanda López"
                  className="apple-pill-input w-full py-2.5 text-xs"
                />
              </div>

              <div>
                <label htmlFor="users-email" className="block font-semibold text-bark mb-1.5">Correo Electrónico *</label>
                <input id="users-email"
                  type="email"
                  required
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  placeholder="usuario@simoa.org"
                  className="apple-pill-input w-full py-2.5 text-xs"
                />
              </div>

              <div>
                <label htmlFor="users-password" className="block font-semibold text-bark mb-1.5">
                  {editingUser ? 'Nueva Contraseña (opcional, mín. 8 caracteres)' : 'Contraseña Inicial * (mín. 8 caracteres)'}
                </label>
                <input id="users-password"
                  type="password"
                  required={!editingUser}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingUser ? 'Dejar vacío para mantener actual' : 'Mínimo 8 caracteres'}
                  className="apple-pill-input w-full py-2.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="users-role" className="block font-semibold text-bark mb-1.5">Rol *</label>
                  <CustomSelect id="users-role"
                    value={rol}
                    disabled={isEditingLastActiveAdmin}
                    onChange={(e) => setRol(e.target.value as BackendRole)}
                    className="apple-pill-select w-full py-2.5 text-xs"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {formatRoleLabel(r)}
                      </option>
                    ))}
                  </CustomSelect>
                </div>

                <div>
                  <label htmlFor="users-state" className="block font-semibold text-bark mb-1.5">Estado de Cuenta *</label>
                  <CustomSelect id="users-state"
                    value={estado}
                    disabled={isEditingLastActiveAdmin}
                    onChange={(e) => setEstado(e.target.value as BackendUserStatus)}
                    className="apple-pill-select w-full py-2.5 text-xs"
                  >
                    <option value="activo">Activo</option>
                    <option value="inactivo">Inactivo</option>
                  </CustomSelect>
                </div>
              </div>

              {isEditingLastActiveAdmin && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    Este es el único administrador activo del sistema. Para cambiar su rol o desactivar su cuenta, primero registra o activa otro usuario Administrador.
                  </span>
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-garden-border/60">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="apple-white-outline-pill px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="apple-blue-pill px-5 py-2 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingUser ? 'Guardar Cambios' : 'Crear Usuario'}</span>
                </button>
              </div>
            </form>
          </div>
        </RecordDialog>
      )}
    </div>
  );
};
