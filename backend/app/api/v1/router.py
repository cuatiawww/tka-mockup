from fastapi import APIRouter

from app.api.v1.endpoints import (
    auth,
    cbt_attempts,
    health,
    integration,
    master_data,
    payments,
    public_landing,
    question_bank,
    registration,
    results_evaluation,
    student_dashboard,
    study_planner,
    tryout_packages,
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
api_router.include_router(tryout_packages.router)
api_router.include_router(cbt_attempts.router)
api_router.include_router(results_evaluation.router)
api_router.include_router(payments.router)
api_router.include_router(study_planner.router)
api_router.include_router(integration.router)
api_router.include_router(users.router)
