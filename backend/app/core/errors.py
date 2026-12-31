from fastapi import Request, status
from fastapi.responses import JSONResponse


class DomainError(Exception):
    def __init__(self, detail: str, status_code: int = status.HTTP_400_BAD_REQUEST):
        self.detail = detail
        self.status_code = status_code


async def domain_error_handler(_: Request, exc: DomainError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "type": "about:blank",
            "title": "Domain error",
            "status": exc.status_code,
            "detail": exc.detail,
        },
    )