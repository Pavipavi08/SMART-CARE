import pg from 'pg';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();
const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const hash = (pw) => bcrypt.hashSync(pw, 10);

async function main() {
  const existing = await pool.query('SELECT COUNT(*) AS c FROM users');
  if (Number(existing.rows[0].c) > 0) {
    console.log('Seed skipped — database already contains users.');
    await pool.end();
    return;
  }
  const c = await pool.connect();
  try {
    await c.query('BEGIN');

    const insUser = async (email, pw, role, name, phone, extra = {}) => {
      const { rows } = await c.query(
        `INSERT INTO users (email, password_hash, role, full_name, phone, whatsapp_number, gender, address)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [email, hash(pw), role, name, phone, extra.whatsapp || phone, extra.gender || 'other', extra.address || 'Bengaluru']
      );
      return rows[0].id;
    };

    // ---------- ADMIN ----------
    const adminId = await insUser('admin@smartcare.com', 'Admin@123', 'admin', 'Dr. Ramesh Iyer (Admin)', '9000000001');

    // ---------- DOCTORS ----------
    const doctors = [
      ['dr.sharma@smartcare.com', 'Doc@123', 'Dr. Ananya Sharma', '9876500002', 'Cardiologist', 12, 'MBBS, MD (Cardiology)', 1500, 'Cardiology', 'Interventional cardiologist.'],
      ['dr.patel@smartcare.com', 'Doc@123', 'Dr. Raj Patel', '9876500003', 'General Physician', 8, 'MBBS, MD (General Medicine)', 500, 'General Medicine', 'Primary care and chronic disease management.'],
      ['dr.nair@smartcare.com', 'Doc@123', 'Dr. Meera Nair', '9876500004', 'Pediatrician', 10, 'MBBS, MD (Pediatrics)', 800, 'Pediatrics', 'Child healthcare specialist.'],
      ['dr.reddy@smartcare.com', 'Doc@123', 'Dr. Kiran Reddy', '9876500005', 'Dermatologist', 7, 'MBBS, MD (Dermatology)', 900, 'Dermatology', 'Skin, hair and nail disorders.'],
      ['dr.khan@smartcare.com', 'Doc@123', 'Dr. Imran Khan', '9876500006', 'Orthopedic Surgeon', 15, 'MBBS, MS (Ortho)', 2000, 'Orthopedics', 'Bone, joint and sports injuries.'],
      ['dr.das@smartcare.com', 'Doc@123', 'Dr. Sunita Das', '9876500007', 'Gynecologist', 11, 'MBBS, MD (OBG)', 1200, 'Gynecology', 'Women\'s health and maternity care.'],
    ];

    for (const [email, pw, name, phone, spec, exp, qual, fee, dept, bio] of doctors) {
      const uid = await insUser(email, pw, 'doctor', name, phone);
      const { rows } = await c.query(
        `INSERT INTO doctors (user_id, specialization, experience_years, qualification, consultation_fee, department, bio)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [uid, spec, exp, qual, fee, dept, bio]
      );
      const docId = rows[0].id;
      // availability Mon-Sat 9:00-13:00 and 15:00-19:00, 30 min slots
      for (const [dow, s, e] of [[1,'09:00','13:00'],[2,'09:00','13:00'],[3,'09:00','13:00'],[4,'09:00','13:00'],[5,'09:00','13:00'],[6,'09:00','13:00'],[0,'10:00','14:00']]) {
        await c.query(
          `INSERT INTO doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_min) VALUES ($1,$2,$3,$4,30)`,
          [docId, dow, s, e]
        );
      }
    }

    // ---------- NURSES ----------
    for (const [email, name, phone] of [
      ['nurse.meera@smartcare.com', 'Nurse Meera Pillai', '9876500010'],
      ['nurse.avinash@smartcare.com', 'Nurse Avinash Kumar', '9876500011'],
      ['nurse.sarah@smartcare.com', 'Nurse Sarah D\'Souza', '9876500012'],
    ]) {
      const uid = await insUser(email, 'Nurse@123', 'nurse', name, phone);
      await c.query(`INSERT INTO nurses (user_id, license_number, specialization, experience_years) VALUES ($1,$2,$3,$4)`,
        [uid, 'KN-' + Math.floor(10000 + Math.random() * 89999), 'General Care', 5]);
    }

    // ---------- LAB TECHNICIANS ----------
    for (const [email, name, phone] of [
      ['lab.tech@smartcare.com', 'Lab Tech. Vikram Joshi', '9876500020'],
      ['lab.tech2@smartcare.com', 'Lab Tech. Priya Menon', '9876500021'],
    ]) {
      const uid = await insUser(email, 'Lab@123', 'lab_technician', name, phone);
      await c.query(`INSERT INTO lab_technicians (user_id, license_number, specialization) VALUES ($1,$2,$3)`,
        [uid, 'LT-' + Math.floor(10000 + Math.random() * 89999), 'Clinical Pathology']);
    }

    // ---------- PATIENTS ----------
    const patients = [
      ['patient@smartcare.com', 'Demo Patient', '9876500100', 'O+', 'Penicillin'],
      ['patient2@smartcare.com', 'Arun Kumar', '9876500101', 'A+', null],
      ['patient3@smartcare.com', 'Lakshmi Devi', '9876500102', 'B-', 'Sulfa drugs'],
      ['patient4@smartcare.com', 'Mohammed Faiz', '9876500103', 'AB+', null],
    ];
    for (const [email, name, phone, bg, allergies] of patients) {
      const uid = await insUser(email, 'Patient@123', 'patient', name, phone, { gender: 'male' });
      await c.query(`INSERT INTO patients (user_id, blood_group, allergies) VALUES ($1,$2,$3)`, [uid, bg, allergies]);
    }

    // ---------- BLOOD DONORS ----------
    for (const [email, name, phone, bg] of [
      ['donor@smartcare.com', 'Donor Rakesh Verma', '9876500200', 'O-'],
      ['donor2@smartcare.com', 'Donor Anita Rao', '9876500201', 'A+'],
      ['donor3@smartcare.com', 'Donor Joseph Mathew', '9876500202', 'B+'],
    ]) {
      const uid = await insUser(email, 'Donor@123', 'blood_donor', name, phone);
      await c.query(`INSERT INTO blood_donors (user_id, blood_group, weight_kg, is_eligible) VALUES ($1,$2,$3,TRUE)`,
        [uid, bg, 65 + Math.random() * 15]);
    }

    // ---------- MEDICINES ----------
    const meds = [
      ['Paracetamol 500mg', 'Paracetamol', 'Analgesic', 25, 500, 10, 30, false],
      ['Amoxicillin 250mg', 'Amoxicillin', 'Antibiotic', 85, 200, 15, 60, true],
      ['Metformin 500mg', 'Metformin', 'Antidiabetic', 40, 300, 20, 90, true],
      ['Atorvastatin 10mg', 'Atorvastatin', 'Statin', 120, 150, 10, 90, true],
      ['Cetirizine 10mg', 'Cetirizine', 'Antihistamine', 30, 400, 10, 30, false],
      ['Insulin Glargine', 'Insulin Glargine', 'Antidiabetic', 850, 60, 5, 180, true],
      ['ORS Powder', 'Oral Rehydration Salts', 'Electrolyte', 20, 800, 25, 365, false],
      ['Vitamin D3 60K', 'Cholecalciferol', 'Supplement', 150, 250, 15, 730, false],
      ['Omeprazole 20mg', 'Omeprazole', 'Antacid', 55, 350, 15, 365, true],
      ['Azithromycin 500mg', 'Azithromycin', 'Antibiotic', 180, 120, 10, 60, true],
    ];
    for (const [name, gen, cat, price, stock, min, expDays, rx] of meds) {
      const exp = new Date(Date.now() + expDays * 86400000).toISOString().slice(0, 10);
      await c.query(
        `INSERT INTO medicines (name, generic_name, category, price, stock_quantity, min_stock_level, expiry_date, requires_prescription)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [name, gen, cat, price, stock, min, exp, rx]
      );
    }

    // ---------- LAB TESTS ----------
    const tests = [
      ['Complete Blood Count (CBC)', 'CBC', 'Hematology', 'Complete blood cell analysis', 450, 'Fasting not required'],
      ['Blood Sugar (Fasting)', 'GLU-F', 'Biochemistry', 'Fasting blood glucose level', 120, '8-10 hours fasting required'],
      ['Thyroid Profile (T3,T4,TSH)', 'THY-P', 'Endocrinology', 'Thyroid function panel', 800, 'Fasting preferred'],
      ['Lipid Profile', 'LIP-P', 'Biochemistry', 'Cholesterol and triglyceride panel', 700, '9-12 hours fasting required'],
      ['Liver Function Test (LFT)', 'LFT', 'Biochemistry', 'Liver enzyme and bilirubin panel', 650, 'Fasting required'],
      ['Kidney Function Test (KFT)', 'KFT', 'Biochemistry', 'Creatinine and urea panel', 600, 'Fasting not required'],
      ['HbA1c', 'HBA1C', 'Biochemistry', 'Glycated hemoglobin', 500, 'Fasting not required'],
      ['Vitamin B12', 'B12', 'Biochemistry', 'Vitamin B12 level', 550, 'Fasting not required'],
    ];
    for (const [name, code, cat, desc, price, prep] of tests) {
      await c.query(`INSERT INTO lab_tests (name, code, category, description, price, preparation_instructions) VALUES ($1,$2,$3,$4,$5,$6)`,
        [name, code, cat, desc, price, prep]);
    }

    // ---------- BLOOD INVENTORY ----------
    for (const bg of ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']) {
      await c.query(`INSERT INTO blood_inventory (blood_group, units_available, minimum_required) VALUES ($1, $2, 5)`,
        [bg, Math.floor(5 + Math.random() * 20)]);
    }

    // ---------- SAMPLE WHEELCHAIR FLEET (tracked via bookings; store ids in notifications) ----------
    // Wheelchairs are conceptual records managed by admins through wheelchair_bookings.

    await c.query('COMMIT');
    console.log('Seed data inserted successfully.');
    console.log('Demo logins -> admin@smartcare.com/Admin@123, patient@smartcare.com/Patient@123, doctor: dr.patel@smartcare.com/Doc@123, nurse.meera@smartcare.com/Nurse@123, lab.tech@smartcare.com/Lab@123, donor@smartcare.com/Donor@123');
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Seed failed:', err);
    process.exit(1);
  } finally {
    c.release();
    await pool.end();
  }
}

export const done = main();
