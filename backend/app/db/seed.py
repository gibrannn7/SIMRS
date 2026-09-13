"""Master Data Seeder for RSU Ibunda Serang."""

import asyncio
import logging
from sqlalchemy import select
from app.core.database import async_session_factory, engine
from app.core.security import get_password_hash
from app.models.dokter import Dokter
from app.models.poli import Poli
from app.models.user import User

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("seeder")

# 1. Master Poliklinik Data
POLI_DATA = [
    {
        "kode_poli": "POL-OBG",
        "ihs_location_id": "b0f81d11-3957-4148-8dfa-0a210dc477aa",
        "nama_poli": "Poli Kebidanan & Kandungan (Obgyn)",
        "lokasi_lantai": 2,
        "is_active": True,
    },
    {
        "kode_poli": "POL-ANA",
        "ihs_location_id": "c1e72e22-4068-4259-9efa-1b321ed588bb",
        "nama_poli": "Poli Anak (Pediatri)",
        "lokasi_lantai": 2,
        "is_active": True,
    },
    {
        "kode_poli": "POL-UMU",
        "ihs_location_id": "d2f83f33-5179-4360-af0b-2c432fe699cc",
        "nama_poli": "Poli Umum",
        "lokasi_lantai": 1,
        "is_active": True,
    },
    {
        "kode_poli": "POL-BED",
        "ihs_location_id": "e3a94a44-6280-4471-b01c-3d543af700dd",
        "nama_poli": "Poli Bedah",
        "lokasi_lantai": 1,
        "is_active": True,
    },
    {
        "kode_poli": "IGD-24J",
        "ihs_location_id": "f4b05b55-7391-4582-c12d-4e654ba811ee",
        "nama_poli": "IGD & VK (Bersalin) 24 Jam",
        "lokasi_lantai": 1,
        "is_active": True,
    },
]

# 2. Master Dokter Data
DOKTER_DATA = [
    {
        "kode_dokter": "DOC-OBG-01",
        "sip_number": "SIP/503/446/DISKES/2024",
        "nama_dokter": "dr. Dian Permata, Sp.OG",
        "spesialisasi": "Obstetri dan Ginekologi",
        "kode_poli": "POL-OBG",
        "ihs_practitioner": "10002345678",
    },
    {
        "kode_dokter": "DOC-ANA-01",
        "sip_number": "SIP/503/447/DISKES/2024",
        "nama_dokter": "dr. Budi Santoso, Sp.A",
        "spesialisasi": "Pediatri (Anak)",
        "kode_poli": "POL-ANA",
        "ihs_practitioner": "10002345679",
    },
    {
        "kode_dokter": "DOC-UMU-01",
        "sip_number": "SIP/503/448/DISKES/2024",
        "nama_dokter": "dr. Ahmad Fauzi",
        "spesialisasi": "Kedokteran Umum",
        "kode_poli": "POL-UMU",
        "ihs_practitioner": "10002345680",
    },
]

# 3. Master User Accounts
USER_DATA = [
    {
        "username": "admin",
        "password_plain": "Admin123!",
        "nama_lengkap": "Front Office Admisi",
        "role": "ADM",
    },
    {
        "username": "dokter",
        "password_plain": "Dokter123!",
        "nama_lengkap": "dr. Dian Permata, Sp.OG",
        "role": "DOC",
    },
    {
        "username": "perawat",
        "password_plain": "Perawat123!",
        "nama_lengkap": "Ns. Siti Rahayu, S.Kep",
        "role": "NRS",
    },
    {
        "username": "farmasi",
        "password_plain": "Farmasi123!",
        "nama_lengkap": "apt. Budi Santoso, S.Farm",
        "role": "PHM",
    },
    {
        "username": "kasir",
        "password_plain": "Kasir123!",
        "nama_lengkap": "Rina Kasir, A.Md",
        "role": "CSH",
    },
]


async def seed_master_data() -> None:
    """Inserts foundational hospital records into MySQL."""
    logger.info("Memulai seeding master data RSU Ibunda...")

    async with async_session_factory() as session:
        # 1. Seed Poli
        poli_map = {}
        for p in POLI_DATA:
            stmt = select(Poli).where(Poli.kode_poli == p["kode_poli"])
            existing = (await session.execute(stmt)).scalar_one_or_none()
            if not existing:
                new_p = Poli(
                    kode_poli=p["kode_poli"],
                    ihs_location_id=p["ihs_location_id"],
                    nama_poli=p["nama_poli"],
                    lokasi_lantai=p["lokasi_lantai"],
                    is_active=p["is_active"],
                )
                session.add(new_p)
                await session.flush()
                poli_map[p["kode_poli"]] = new_p.id
                logger.info("Poli ditambahkan: %s (%s)", p["nama_poli"], p["kode_poli"])
            else:
                poli_map[p["kode_poli"]] = existing.id
                logger.info("Poli sudah ada: %s", p["kode_poli"])

        # 2. Seed Dokter
        for d in DOKTER_DATA:
            stmt = select(Dokter).where(Dokter.kode_dokter == d["kode_dokter"])
            existing = (await session.execute(stmt)).scalar_one_or_none()
            if not existing:
                target_poli_id = poli_map[d["kode_poli"]]
                new_d = Dokter(
                    kode_dokter=d["kode_dokter"],
                    sip_number=d["sip_number"],
                    nama_dokter=d["nama_dokter"],
                    spesialisasi=d["spesialisasi"],
                    poli_id=target_poli_id,
                    ihs_practitioner=d["ihs_practitioner"],
                )
                session.add(new_d)
                logger.info("Dokter ditambahkan: %s (%s)", d["nama_dokter"], d["kode_dokter"])
            else:
                logger.info("Dokter sudah ada: %s", d["kode_dokter"])

        # 3. Seed Users
        for u in USER_DATA:
            stmt = select(User).where(User.username == u["username"])
            existing = (await session.execute(stmt)).scalar_one_or_none()
            if not existing:
                hashed = get_password_hash(u["password_plain"])
                new_u = User(
                    username=u["username"],
                    hashed_password=hashed,
                    nama_lengkap=u["nama_lengkap"],
                    role=u["role"],
                    is_active=True,
                )
                session.add(new_u)
                logger.info("User ditambahkan: %s [Role: %s]", u["username"], u["role"])
            else:
                logger.info("User sudah ada: %s", u["username"])

        await session.commit()

    await engine.dispose()
    logger.info("Seeding master data selesai dengan sukses.")


if __name__ == "__main__":
    asyncio.run(seed_master_data())
