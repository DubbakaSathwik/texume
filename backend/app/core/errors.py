from typing import Any


class AppError(Exception):
    """An error that is safe to show to the user."""

    def __init__(
        self,
        status: int,
        code: str,
        message: str,
        *,
        fields: dict[str, str] | None = None,
        details: dict[str, Any] | None = None,
        retry_after: int | None = None,
    ) -> None:
        super().__init__(code)
        self.status = status
        self.code = code
        self.message = message
        self.fields = fields or {}
        self.details = details or {}
        self.retry_after = retry_after


def not_found(what: str) -> AppError:
    return AppError(404, "not_found", f"{what} was not found.")


def conflict() -> AppError:
    return AppError(409, "changed_elsewhere", "This was changed in another tab. Reload to see it.")


def body(code: str, message: str, request_id: str, **extra: Any) -> dict[str, Any]:
    error = {"code": code, "message": message, "request_id": request_id}
    return {"error": {**error, **{k: v for k, v in extra.items() if v}}}
