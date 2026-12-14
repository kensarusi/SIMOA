from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field

RoleType = Literal["Superadministrador", "Administrador", "Operador"]
TenantRoleType = Literal["Administrador", "Operador"]
UserStatusType = Literal["activo", "inactivo"]
ThemePreferenceType = Literal["light", "dark", "auto"]


class LoginRequest(BaseModel):
    correo: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserProfile(BaseModel):
    plataforma_activa: bool = False
    id_usuario: int
    nombre: str
    correo: EmailStr
    rol: RoleType
    estado: UserStatusType
    organizacion_id: Optional[str] = None
    organizacion_nombre: Optional[str] = None
    es_demo: Optional[bool] = None
    onboarding_completado: Optional[bool] = None
    permisos_invernaderos: Optional[List[Dict[str, Any]]] = None
    fecha_creacion: Optional[str] = None
    fecha_actualizacion: Optional[str] = None


class ActivateAccountRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    password: str = Field(..., min_length=8, max_length=128)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    user: UserProfile
    message: str


class CreateUserRequest(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=120)
    correo: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    rol: TenantRoleType = "Operador"
    estado: UserStatusType = "activo"


class UpdateUserRequest(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=120)
    correo: EmailStr
    rol: TenantRoleType
    estado: UserStatusType
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)


class UpdateUserRoleRequest(BaseModel):
    rol: TenantRoleType


class UpdateUserStatusRequest(BaseModel):
    estado: UserStatusType


class MessageResponse(BaseModel):
    message: str


class UserPreferencesUpdate(BaseModel):
    tema: ThemePreferenceType = "light"
    zona_preferida_id: Optional[str] = Field(default=None, max_length=64)
    preferencias_visualizacion: Optional[Dict[str, Any]] = None


class UserPreferencesResponse(BaseModel):
    tema: ThemePreferenceType = "light"
    zona_preferida_id: Optional[str] = None
    preferencias_visualizacion: Dict[str, Any] = Field(default_factory=dict)
    fecha_actualizacion: Optional[str] = None
