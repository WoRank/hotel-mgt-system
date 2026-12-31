import asyncio
from datetime import date, timedelta

import pytest

from app.models.guest import Guest
from app.models.property import Property, Room, RoomType
from app.models.user import User
from app.core.security import hash_password


@pytest.mark.asyncio
async def test_double_booking_is_rejected(db, client):
    prop = Property(name="Test Hotel")
    db.add(prop); await db.flush()
    rt = RoomType(property_id=prop.id, name="Standard", base_rate=500)
    db.add(rt); await db.flush()
    room = Room(property_id=prop.id, room_type_id=rt.id, number="101")
    db.add(room); await db.flush()
    guest = Guest(property_id=prop.id, full_name="Ama Mensah")
    db.add(guest); await db.flush()
    admin = User(email="admin@test.com", full_name="Admin",
                 hashed_password=hash_password("secret"), role="super_admin")
    db.add(admin); await db.commit()

    # Login
    r = await client.post("/api/v1/auth/login",
                          json={"email": "admin@test.com", "password": "secret"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    ci = date.today() + timedelta(days=1)
    co = ci + timedelta(days=2)
    body = {
        "property_id": str(prop.id), "guest_id": str(guest.id),
        "check_in_date": str(ci), "check_out_date": str(co),
        "rooms": [{"room_id": str(room.id), "rate": "500.00"}],
    }
    r1 = await client.post("/api/v1/reservations", json=body, headers=headers)
    assert r1.status_code == 201
    # Overlapping dates on same room → 409
    r2 = await client.post("/api/v1/reservations", json=body, headers=headers)
    assert r2.status_code == 409