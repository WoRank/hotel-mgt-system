from fastapi import APIRouter

from app.api.v1 import auth, guests, inventory, pos, procurement, properties, room_types, reservations, stores, rooms, users
from app.api.v1 import housekeeping
from app.api.v1 import shifts

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(rooms.router)
api_router.include_router(stores.router)
api_router.include_router(guests.router)
api_router.include_router(reservations.router)
api_router.include_router(properties.router)
api_router.include_router(pos.router)
api_router.include_router(inventory.router)
api_router.include_router(procurement.router)
api_router.include_router(housekeeping.router)
api_router.include_router(room_types.router)
api_router.include_router(shifts.router)