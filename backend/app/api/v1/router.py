from fastapi import APIRouter

from app.api.v1.endpoints import (
    auth,
    health,
    master_data,
    public_landing,
    question_bank,
    registration,
    student_dashboard,
    users,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(auth.admin_roles_router)
api_router.include_router(registration.router)
api_router.include_router(master_data.router)
api_router.include_router(public_landing.router)
api_router.include_router(question_bank.router)
api_router.include_router(student_dashboard.router)
api_router.include_router(users.router)
