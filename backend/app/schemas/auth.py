import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=256)

class RegisterRequest(LoginRequest):
    password: str = Field(min_length=12, max_length=256)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not any(c.islower() for c in value):
            raise ValueError("Password must contain a lowercase letter")
        if not any(c.isupper() for c in value):
            raise ValueError("Password must contain an uppercase letter")
        if not any(c.isdigit() for c in value):
            raise ValueError("Password must contain a digit")
        return value

class TokenRequest(BaseModel):
    token: str = Field(min_length=20)

class PasswordResetRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)

class PasswordResetConfirm(BaseModel):
    token: str = Field(min_length=20)
    password: str = Field(min_length=12, max_length=256)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not any(c.islower() for c in value):
            raise ValueError("Password must contain a lowercase letter")
        if not any(c.isupper() for c in value):
            raise ValueError("Password must contain an uppercase letter")
        if not any(c.isdigit() for c in value):
            raise ValueError("Password must contain a digit")
        return value


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ApiKeyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class ApiKeyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    key_prefix: str
    created_at: datetime
    last_used_at: datetime | None = None
    revoked_at: datetime | None = None


class ApiKeyCreatedOut(ApiKeyOut):
    key: str


class ProviderStatusOut(BaseModel):
    provider: str
    name: str
    configured: bool


class FallbackSettingsOut(BaseModel):
    fallback_order: list[str]
    available_models: list[str]
    judge_model: str
    mock_llm: bool
    updated_at: datetime | None = None
    providers: list[ProviderStatusOut]


class FallbackSettingsUpdate(BaseModel):
    fallback_order: list[str] = Field(min_length=1, max_length=50)

class ProviderCredentialCreate(BaseModel):
    provider: str = Field(min_length=2, max_length=64)
    api_key: str = Field(min_length=8, max_length=4096)

class ProviderCredentialOut(BaseModel):
    id: uuid.UUID
    provider: str
    masked_key: str
    status: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
