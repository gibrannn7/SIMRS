"""Initial SIMRS-IBUNDA database schema.

Revision ID: 001
Revises:
Create Date: 2026-09-04 05:40:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Master Pasien
    op.create_table(
        "pasien",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("nomor_rm", sa.String(length=12), nullable=False, comment="Format: YYMMDD-XXXX"),
        sa.Column("nik_encrypted", sa.VARBINARY(length=256), nullable=False),
        sa.Column("nik_hash", sa.CHAR(length=64), nullable=False),
        sa.Column("no_bpjs_encrypted", sa.VARBINARY(length=256), nullable=True),
        sa.Column("no_bpjs_hash", sa.CHAR(length=64), nullable=True),
        sa.Column("nama_pasien", sa.String(length=150), nullable=False),
        sa.Column("jenis_kelamin", sa.Enum("L", "P", name="jenis_kelamin_enum"), nullable=False),
        sa.Column("tanggal_lahir", sa.Date(), nullable=False),
        sa.Column(
            "golongan_darah",
            sa.Enum("A", "B", "AB", "O", "TIDAK_TAHU", name="golongan_darah_enum"),
            server_default="TIDAK_TAHU",
            nullable=False,
        ),
        sa.Column("no_telepon", sa.String(length=20), nullable=True),
        sa.Column("alamat_domisili", sa.Text(), nullable=False),
        sa.Column("ihs_number", sa.String(length=50), nullable=True, comment="Identitas Pasien SATUSEHAT"),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nomor_rm"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )
    op.create_index("idx_nik_hash", "pasien", ["nik_hash"], unique=False)
    op.create_index("idx_bpjs_hash", "pasien", ["no_bpjs_hash"], unique=False)
    op.create_index("idx_nama_tgllahir", "pasien", ["nama_pasien", "tanggal_lahir"], unique=False)

    # 2. Master Poliklinik & Unit
    op.create_table(
        "poli",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column(
            "kode_poli",
            sa.String(length=10),
            nullable=False,
            comment="Kode poli internal (misal: POL-OBG, POL-ANA)",
        ),
        sa.Column(
            "ihs_location_id",
            sa.String(length=50),
            nullable=True,
            comment="Location ID resmi SATUSEHAT FHIR",
        ),
        sa.Column("nama_poli", sa.String(length=100), nullable=False),
        sa.Column("lokasi_lantai", sa.SmallInteger(), server_default="1", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default="1", nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("kode_poli"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )

    # 3. Master Dokter
    op.create_table(
        "dokter",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column(
            "kode_dokter",
            sa.String(length=20),
            nullable=False,
            comment="Kode identitas internal dokter (misal: DOC-001)",
        ),
        sa.Column("sip_number", sa.String(length=50), nullable=False),
        sa.Column("nama_dokter", sa.String(length=150), nullable=False),
        sa.Column("spesialisasi", sa.String(length=100), nullable=False),
        sa.Column("poli_id", sa.Integer(), nullable=False),
        sa.Column(
            "ihs_practitioner",
            sa.String(length=50),
            nullable=True,
            comment="Practitioner ID resmi SATUSEHAT",
        ),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["poli_id"], ["poli.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("kode_dokter"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )

    # 4. Kunjungan / Encounter
    op.create_table(
        "kunjungan",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("nomor_registrasi", sa.String(length=20), nullable=False),
        sa.Column("pasien_id", sa.BigInteger(), nullable=False),
        sa.Column("poli_id", sa.Integer(), nullable=False),
        sa.Column("dokter_id", sa.Integer(), nullable=False),
        sa.Column(
            "penjamin",
            sa.Enum("UMUM", "BPJS", "ASURANSI_SWASTA", name="penjamin_enum"),
            server_default="UMUM",
            nullable=False,
        ),
        sa.Column("nomor_sep", sa.String(length=50), nullable=True, comment="Diisi jika penjamin BPJS"),
        sa.Column(
            "status_kunjungan",
            sa.Enum(
                "MENUNGGU_TRIAGE",
                "MENUNGGU_DOKTER",
                "DIPERIKSA",
                "FARMASI",
                "KASIR",
                "SELESAI",
                "BATAL",
                name="status_kunjungan_enum",
            ),
            server_default="MENUNGGU_TRIAGE",
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["dokter_id"], ["dokter.id"]),
        sa.ForeignKeyConstraint(["pasien_id"], ["pasien.id"]),
        sa.ForeignKeyConstraint(["poli_id"], ["poli.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nomor_registrasi"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )
    op.create_index("idx_tgl_status", "kunjungan", ["created_at", "status_kunjungan"], unique=False)

    # 5. Antrean Pasien
    op.create_table(
        "antrean",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("kunjungan_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "kode_awalan",
            sa.String(length=2),
            nullable=False,
            comment="A: Obgyn, B: Anak, C: Umum, D: Bedah, G: IGD",
        ),
        sa.Column("nomor_urut", sa.SmallInteger(), nullable=False),
        sa.Column("nomor_lengkap", sa.String(length=10), nullable=False, comment="Contoh: A-012"),
        sa.Column(
            "status_panggilan",
            sa.Enum(
                "BELUM",
                "PANGGIL_LOKET",
                "PANGGIL_POLI",
                "SEDANG_DILAYANI",
                "LEWAT",
                "SELESAI",
                name="status_panggilan_enum",
            ),
            server_default="BELUM",
            nullable=False,
        ),
        sa.Column("waktu_panggil", sa.DateTime(), nullable=True),
        sa.Column("counter_panggilan", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["kunjungan_id"], ["kunjungan.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("kunjungan_id"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )
    op.create_index("idx_antrean_hari_ini", "antrean", ["created_at", "status_panggilan"], unique=False)

    # 6. Rekam Medis Elektronik (RME)
    op.create_table(
        "rekam_medis",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("kunjungan_id", sa.BigInteger(), nullable=False),
        sa.Column("dokter_id", sa.Integer(), nullable=False),
        sa.Column("sistole", sa.SmallInteger(), nullable=True),
        sa.Column("diastole", sa.SmallInteger(), nullable=True),
        sa.Column("suhu_tubuh", sa.Numeric(precision=4, scale=1), nullable=True),
        sa.Column("nadi", sa.SmallInteger(), nullable=True),
        sa.Column("pernapasan", sa.SmallInteger(), nullable=True),
        sa.Column("berat_badan", sa.Numeric(precision=5, scale=2), nullable=True),
        sa.Column("tinggi_badan", sa.Numeric(precision=5, scale=2), nullable=True),
        sa.Column("keluhan_utama", sa.Text(), nullable=False),
        sa.Column("riwayat_penyakit", sa.Text(), nullable=True),
        sa.Column("diagnosis_icd10_primer", sa.String(length=10), nullable=False),
        sa.Column("diagnosis_icd10_sekunder", sa.JSON(), nullable=True, comment="Array ICD-10 tambahan"),
        sa.Column("tindakan_icd9", sa.JSON(), nullable=True, comment="Array ICD-9 CM"),
        sa.Column("catatan_klinis", sa.Text(), nullable=True),
        sa.Column(
            "partograf_data",
            sa.JSON(),
            nullable=True,
            comment="Khusus persalinan/obgyn: bukaan, djj, his",
        ),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["dokter_id"], ["dokter.id"]),
        sa.ForeignKeyConstraint(["kunjungan_id"], ["kunjungan.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("kunjungan_id"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )

    # 7. Resep Obat Header
    op.create_table(
        "resep_obat",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("kunjungan_id", sa.BigInteger(), nullable=False),
        sa.Column("dokter_id", sa.Integer(), nullable=False),
        sa.Column("nomor_resep", sa.String(length=25), nullable=False),
        sa.Column(
            "status_resep",
            sa.Enum(
                "MENUNGGU_VERIFIKASI",
                "DIRACIK",
                "SIAP_DIAMBIL",
                "SELESAI",
                name="status_resep_enum",
            ),
            server_default="MENUNGGU_VERIFIKASI",
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["dokter_id"], ["dokter.id"]),
        sa.ForeignKeyConstraint(["kunjungan_id"], ["kunjungan.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nomor_resep"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )

    # 8. Resep Obat Detail
    op.create_table(
        "resep_detail",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("resep_id", sa.BigInteger(), nullable=False),
        sa.Column("nama_obat", sa.String(length=150), nullable=False),
        sa.Column(
            "bentuk_sediaan",
            sa.Enum("TABLET", "SIRUP", "INJEKSI", "SALEP", "KAPSUL", name="bentuk_sediaan_enum"),
            nullable=False,
        ),
        sa.Column("jumlah", sa.SmallInteger(), nullable=False),
        sa.Column(
            "aturan_pakai",
            sa.String(length=100),
            nullable=False,
            comment="Contoh: 3x1 hari setelah makan",
        ),
        sa.Column("iterasi", sa.SmallInteger(), server_default="0", nullable=False),
        sa.ForeignKeyConstraint(["resep_id"], ["resep_obat.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )

    # 9. Audit Trail Nir-Manipulasi
    op.create_table(
        "audit_trail",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("ip_address", sa.String(length=45), nullable=False),
        sa.Column("aksi", sa.String(length=50), nullable=False),
        sa.Column("tabel_terdampak", sa.String(length=50), nullable=False),
        sa.Column("record_id", sa.BigInteger(), nullable=False),
        sa.Column("payload_before", sa.JSON(), nullable=True),
        sa.Column("payload_after", sa.JSON(), nullable=True),
        sa.Column("previous_hash", sa.CHAR(length=64), nullable=False),
        sa.Column("current_hash", sa.CHAR(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )
    op.create_index("idx_actor_time", "audit_trail", ["user_id", "created_at"], unique=False)


def downgrade() -> None:
    op.drop_index("idx_actor_time", table_name="audit_trail")
    op.drop_table("audit_trail")
    op.drop_table("resep_detail")
    op.drop_table("resep_obat")
    op.drop_table("rekam_medis")
    op.drop_index("idx_antrean_hari_ini", table_name="antrean")
    op.drop_table("antrean")
    op.drop_index("idx_tgl_status", table_name="kunjungan")
    op.drop_table("kunjungan")
    op.drop_table("dokter")
    op.drop_table("poli")
    op.drop_index("idx_nama_tgllahir", table_name="pasien")
    op.drop_index("idx_bpjs_hash", table_name="pasien")
    op.drop_index("idx_nik_hash", table_name="pasien")
    op.drop_table("pasien")
