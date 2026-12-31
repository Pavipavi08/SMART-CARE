-- ============================================================
-- SMARTCARE - Hospital Management System
-- PostgreSQL schema (29 tables)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    role            VARCHAR(30) NOT NULL CHECK (role IN
                    ('patient','doctor','nurse','lab_technician','admin','blood_donor')),
    full_name       VARCHAR(150) NOT NULL,
    phone           VARCHAR(20),
    whatsapp_number VARCHAR(20),
    date_of_birth   DATE,
    gender          VARCHAR(10),
    address         TEXT,
    avatar_url      TEXT,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

-- 2. PATIENTS
CREATE TABLE IF NOT EXISTS patients (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blood_group     VARCHAR(5),
    allergies       TEXT,
    chronic_conditions TEXT,
    emergency_contact_name VARCHAR(150),
    emergency_contact_phone VARCHAR(20),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 3. DOCTORS
CREATE TABLE IF NOT EXISTS doctors (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    specialization  VARCHAR(100) NOT NULL,
    experience_years INT DEFAULT 0,
    qualification   VARCHAR(200),
    consultation_fee NUMERIC(10,2) DEFAULT 0,
    department      VARCHAR(100),
    bio             TEXT,
    video_consult_enabled BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 4. NURSES
CREATE TABLE IF NOT EXISTS nurses (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    license_number  VARCHAR(50),
    specialization  VARCHAR(100),
    experience_years INT DEFAULT 0,
    home_visit_enabled BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 5. LAB TECHNICIANS
CREATE TABLE IF NOT EXISTS lab_technicians (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    license_number  VARCHAR(50),
    specialization  VARCHAR(100),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 6. APPOINTMENTS
CREATE TABLE IF NOT EXISTS appointments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id      UUID NOT NULL REFERENCES patients(id),
    doctor_id       UUID NOT NULL REFERENCES doctors(id),
    appointment_date DATE NOT NULL,
    start_time      TIME NOT NULL,
    end_time        TIME NOT NULL,
    type            VARCHAR(20) NOT NULL DEFAULT 'in_person'
                    CHECK (type IN ('in_person','video')),
    status          VARCHAR(20) NOT NULL DEFAULT 'booked'
                    CHECK (status IN ('booked','confirmed','completed','cancelled','no_show')),
    reason          TEXT,
    queue_position  INT,
    wheelchair_request BOOLEAN DEFAULT FALSE,
    wheelchair_booking_id UUID,
    video_consultation_id UUID,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (doctor_id, appointment_date, start_time)
);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date ON appointments(doctor_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);

-- 7. DOCTOR AVAILABILITY
CREATE TABLE IF NOT EXISTS doctor_availability (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id       UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    day_of_week     INT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    start_time      TIME NOT NULL,
    end_time        TIME NOT NULL,
    slot_duration_min INT DEFAULT 30,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 8. WAITING QUEUE
CREATE TABLE IF NOT EXISTS waiting_queue (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id  UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    doctor_id       UUID NOT NULL REFERENCES doctors(id),
    patient_id      UUID NOT NULL REFERENCES patients(id),
    position        INT NOT NULL,
    estimated_wait_min INT,
    status          VARCHAR(20) DEFAULT 'waiting'
                    CHECK (status IN ('waiting','called','in_consultation','completed','cancelled')),
    checked_in_at   TIMESTAMPTZ DEFAULT NOW(),
    called_at       TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_queue_doctor_status ON waiting_queue(doctor_id, status);

-- 9. WHEELCHAIR BOOKINGS
CREATE TABLE IF NOT EXISTS wheelchair_bookings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id      UUID NOT NULL REFERENCES patients(id),
    appointment_id  UUID REFERENCES appointments(id) ON DELETE SET NULL,
    wheelchair_number VARCHAR(20),
    booking_date    DATE NOT NULL,
    start_time      TIME,
    end_time        TIME,
    status          VARCHAR(20) DEFAULT 'pending'
                    CHECK (status IN ('pending','approved','rejected','assigned','in_use','returned','cancelled')),
    mobility_notes  TEXT,
    assigned_by     UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 10. VIDEO CONSULTATIONS
CREATE TABLE IF NOT EXISTS video_consultations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id  UUID REFERENCES appointments(id) ON DELETE SET NULL,
    patient_id      UUID NOT NULL REFERENCES patients(id),
    doctor_id       UUID NOT NULL REFERENCES doctors(id),
    room_id         VARCHAR(100) UNIQUE NOT NULL,
    status          VARCHAR(20) DEFAULT 'scheduled'
                    CHECK (status IN ('scheduled','active','completed','cancelled')),
    scheduled_at    TIMESTAMPTZ NOT NULL,
    started_at      TIMESTAMPTZ,
    ended_at        TIMESTAMPTZ,
    notes           TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 11. MEDICINES
CREATE TABLE IF NOT EXISTS medicines (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(200) NOT NULL,
    generic_name    VARCHAR(200),
    category        VARCHAR(100),
    price           NUMERIC(10,2) NOT NULL,
    stock_quantity  INT NOT NULL DEFAULT 0,
    min_stock_level INT DEFAULT 10,
    expiry_date     DATE,
    requires_prescription BOOLEAN DEFAULT FALSE,
    description     TEXT,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_medicines_name ON medicines(name);

-- 12. MEDICINE ORDERS
CREATE TABLE IF NOT EXISTS medicine_orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id      UUID NOT NULL REFERENCES patients(id),
    prescription_id UUID,
    total_amount    NUMERIC(10,2) DEFAULT 0,
    status          VARCHAR(20) DEFAULT 'pending'
                    CHECK (status IN ('pending','confirmed','processing','ready','delivered','cancelled')),
    delivery_address TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medicine_order_items (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES medicine_orders(id) ON DELETE CASCADE,
    medicine_id     UUID NOT NULL REFERENCES medicines(id),
    quantity        INT NOT NULL CHECK (quantity > 0),
    unit_price      NUMERIC(10,2) NOT NULL
);

-- 13. NURSE BOOKINGS
CREATE TABLE IF NOT EXISTS nurse_bookings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id      UUID NOT NULL REFERENCES patients(id),
    nurse_id        UUID NOT NULL REFERENCES nurses(id),
    booking_date    DATE NOT NULL,
    start_time      TIME NOT NULL,
    end_time        TIME NOT NULL,
    service_type    VARCHAR(50) NOT NULL DEFAULT 'injection',
    booking_type    VARCHAR(20) DEFAULT 'hospital'
                    CHECK (booking_type IN ('hospital','home')),
    address         TEXT,
    prescription_url TEXT,
    status          VARCHAR(20) DEFAULT 'pending'
                    CHECK (status IN ('pending','accepted','rejected','completed','cancelled')),
    nurse_notes     TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 14. BLOOD DONORS
CREATE TABLE IF NOT EXISTS blood_donors (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blood_group     VARCHAR(5) NOT NULL,
    weight_kg       NUMERIC(5,2),
    last_donation_date DATE,
    is_eligible     BOOLEAN DEFAULT TRUE,
    eligibility_verified_by UUID REFERENCES users(id),
    eligibility_verified_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 15. BLOOD DONATIONS
CREATE TABLE IF NOT EXISTS blood_donations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donor_id        UUID NOT NULL REFERENCES blood_donors(id),
    blood_group     VARCHAR(5) NOT NULL,
    donation_date   DATE NOT NULL,
    units_collected INT DEFAULT 1,
    hemoglobin_level NUMERIC(4,1),
    verified        BOOLEAN DEFAULT FALSE,
    verified_by     UUID REFERENCES users(id),
    certificate_url TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_donations_group_date ON blood_donations(blood_group, donation_date);

-- 16. BLOOD INVENTORY
CREATE TABLE IF NOT EXISTS blood_inventory (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    blood_group     VARCHAR(5) NOT NULL UNIQUE,
    units_available INT DEFAULT 0,
    minimum_required INT DEFAULT 5,
    location        VARCHAR(150) DEFAULT 'Main Blood Bank',
    last_updated    TIMESTAMPTZ DEFAULT NOW(),
    updated_by      UUID REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS blood_requests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id      UUID REFERENCES patients(id),
    blood_group     VARCHAR(5) NOT NULL,
    units_required  INT NOT NULL DEFAULT 1,
    urgency         VARCHAR(20) DEFAULT 'normal'
                    CHECK (urgency IN ('normal','urgent','critical')),
    status          VARCHAR(20) DEFAULT 'open'
                    CHECK (status IN ('open','fulfilled','cancelled')),
    reason          TEXT,
    created_by      UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    fulfilled_at    TIMESTAMPTZ
);

-- 17. DONATION REWARDS
CREATE TABLE IF NOT EXISTS donation_rewards (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donor_id        UUID NOT NULL REFERENCES blood_donors(id),
    donation_id     UUID REFERENCES blood_donations(id),
    points          INT DEFAULT 0,
    badge          VARCHAR(50),
    description     TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 18. ACCIDENT REPORTS
CREATE TABLE IF NOT EXISTS accident_reports (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id       VARCHAR(30) UNIQUE NOT NULL,
    reported_by     UUID REFERENCES users(id),
    location        TEXT NOT NULL,
    incident_date   DATE NOT NULL,
    incident_time   TIME NOT NULL,
    description     TEXT,
    patient_name    VARCHAR(150),
    patient_phone   VARCHAR(20),
    injuries        TEXT,
    image_url       TEXT,
    status          VARCHAR(20) DEFAULT 'reported'
                    CHECK (status IN ('reported','acknowledged','in_progress','resolved','closed')),
    assigned_staff  UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_accidents_status ON accident_reports(status);

-- 19. LAB TESTS
CREATE TABLE IF NOT EXISTS lab_tests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(200) NOT NULL,
    code            VARCHAR(50) UNIQUE,
    category        VARCHAR(100),
    description     TEXT,
    price           NUMERIC(10,2) NOT NULL,
    preparation_instructions TEXT,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 20. LAB TEST BOOKINGS
CREATE TABLE IF NOT EXISTS lab_test_bookings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id      VARCHAR(30) UNIQUE NOT NULL,
    patient_id      UUID NOT NULL REFERENCES patients(id),
    lab_location    VARCHAR(150) DEFAULT 'Main Laboratory',
    booking_date    DATE NOT NULL,
    booking_time    TIME NOT NULL,
    total_amount    NUMERIC(10,2) DEFAULT 0,
    payment_status  VARCHAR(20) DEFAULT 'pending'
                    CHECK (payment_status IN ('pending','paid','refunded')),
    status          VARCHAR(20) DEFAULT 'booked'
                    CHECK (status IN ('booked','sample_collected','processing','report_ready','completed','cancelled')),
    report_shared_consent BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS lab_booking_tests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id      UUID NOT NULL REFERENCES lab_test_bookings(id) ON DELETE CASCADE,
    test_id         UUID NOT NULL REFERENCES lab_tests(id),
    price           NUMERIC(10,2) NOT NULL
);

-- 21. LAB SAMPLES
CREATE TABLE IF NOT EXISTS lab_samples (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id      UUID NOT NULL REFERENCES lab_test_bookings(id),
    tracking_id     VARCHAR(30) UNIQUE NOT NULL,
    collected_by    UUID REFERENCES users(id),
    collected_at    TIMESTAMPTZ,
    status          VARCHAR(20) DEFAULT 'pending'
                    CHECK (status IN ('pending','collected','processing','tested','reported')),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 22. LAB RESULTS
CREATE TABLE IF NOT EXISTS lab_results (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sample_id       UUID NOT NULL REFERENCES lab_samples(id) ON DELETE CASCADE,
    test_id         UUID NOT NULL REFERENCES lab_tests(id),
    test_name       VARCHAR(200) NOT NULL,
    measured_value  NUMERIC(12,3) NOT NULL,
    unit            VARCHAR(50),
    reference_range VARCHAR(100),
    is_abnormal     BOOLEAN DEFAULT FALSE,
    entered_by      UUID REFERENCES users(id),
    entered_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 23. LAB REPORTS
CREATE TABLE IF NOT EXISTS lab_reports (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id      UUID NOT NULL REFERENCES lab_test_bookings(id),
    sample_id       UUID REFERENCES lab_samples(id),
    report_url      TEXT,
    status          VARCHAR(20) DEFAULT 'draft'
                    CHECK (status IN ('draft','pending_verification','approved','published')),
    generated_by    UUID REFERENCES users(id),
    generated_at    TIMESTAMPTZ DEFAULT NOW(),
    published_at    TIMESTAMPTZ
);

-- 24. LAB REPORT APPROVALS
CREATE TABLE IF NOT EXISTS lab_report_approvals (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id       UUID NOT NULL REFERENCES lab_reports(id) ON DELETE CASCADE,
    approved_by     UUID NOT NULL REFERENCES users(id),
    action          VARCHAR(20) NOT NULL CHECK (action IN ('approved','rejected','published')),
    remarks         TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 25. WHATSAPP NOTIFICATIONS
CREATE TABLE IF NOT EXISTS whatsapp_notifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID REFERENCES users(id),
    phone           VARCHAR(20),
    template_name   VARCHAR(100),
    message_type    VARCHAR(50) NOT NULL,
    related_entity_type VARCHAR(50),
    related_entity_id   UUID,
    secure_link     TEXT,
    link_expires_at TIMESTAMPTZ,
    status          VARCHAR(20) DEFAULT 'queued'
                    CHECK (status IN ('queued','sent','delivered','read','failed')),
    provider_message_id VARCHAR(200),
    sent_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 26. PRESCRIPTIONS
CREATE TABLE IF NOT EXISTS prescriptions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultation_id UUID,
    appointment_id  UUID REFERENCES appointments(id) ON DELETE SET NULL,
    patient_id      UUID NOT NULL REFERENCES patients(id),
    doctor_id       UUID NOT NULL REFERENCES doctors(id),
    diagnosis       TEXT,
    notes           TEXT,
    medicines       JSONB DEFAULT '[]',
    pdf_url         TEXT,
    issued_at       TIMESTAMPTZ DEFAULT NOW()
);

-- 27. MEDICAL RECORDS
CREATE TABLE IF NOT EXISTS medical_records (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id      UUID NOT NULL REFERENCES patients(id),
    doctor_id       UUID REFERENCES doctors(id),
    record_type     VARCHAR(50) NOT NULL,
    title           VARCHAR(200),
    content         TEXT,
    file_url        TEXT,
    created_by      UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_medical_records_patient ON medical_records(patient_id);

-- 28. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title           VARCHAR(200) NOT NULL,
    message         TEXT,
    type            VARCHAR(30) DEFAULT 'info',
    related_entity_type VARCHAR(50),
    related_entity_id   UUID,
    is_read         BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

-- 29. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID REFERENCES users(id),
    action          VARCHAR(100) NOT NULL,
    entity_type     VARCHAR(50),
    entity_id       UUID,
    details         JSONB,
    ip_address      VARCHAR(50),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);

-- Helpful view: doctor directory with user info
CREATE OR REPLACE VIEW doctor_directory AS
SELECT d.id AS doctor_id, d.user_id, u.full_name, u.phone, u.avatar_url,
       d.specialization, d.experience_years, d.consultation_fee,
       d.department, d.bio, d.video_consult_enabled
FROM doctors d JOIN users u ON u.id = d.user_id
WHERE u.is_active = TRUE;
