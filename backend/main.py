import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from config import settings
from database import engine
from routers import activities, auth, businesses, contacts, dashboard, leads, users

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("urban_crm")

if (
    settings.APP_ENV.strip().lower() == "production"
    and settings.SECRET_KEY.startswith(("dev-only", "CHANGE_ME"))
):
    raise RuntimeError("SECRET_KEY must be set to a strong random value in production.")

app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "REST API for **Urban CRM** — a modular Business and Client Relationship Management system "
        "built with FastAPI, SQLAlchemy, and PostgreSQL."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    formatted_errors = []
    for err in exc.errors():
        loc = ".".join(str(part) for part in err.get("loc", []) if part != "body")
        msg = err.get("msg", "Invalid value")
        formatted_errors.append({"field": loc or "request", "message": msg})
    first_msg = formatted_errors[0]["message"] if formatted_errors else "Validation error"
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={
            "detail": f"{formatted_errors[0]['field']}: {first_msg}" if formatted_errors else first_msg,
            "errors": formatted_errors,
        },
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(_request: Request, exc: SQLAlchemyError):
    logger.exception("Database error occurred: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "A database error occurred while processing your request."},
    )


@app.get("/", tags=["Health"])
def root():
    return {
        "name": settings.APP_NAME,
        "version": "1.0.0",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/api/health", tags=["Health"])
def health_check():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "connected"}
    except Exception as exc:
        logger.warning("Database health check failed: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "degraded",
                "database": "disconnected",
                "detail": "Unable to connect to the database. Verify DATABASE_URL in backend/.env.",
            },
        )


# Mount domain routers
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(dashboard.router)
app.include_router(businesses.router)
app.include_router(contacts.router)
app.include_router(leads.router)
app.include_router(activities.router)
