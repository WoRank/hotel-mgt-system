from fastapi import APIRouter

from app.api.v1 import auth, guests, properties, reservations, rooms, users

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(rooms.router)
api_router.include_router(guests.router)
api_router.include_router(reservations.router)
api_router.include_router(properties.router)
