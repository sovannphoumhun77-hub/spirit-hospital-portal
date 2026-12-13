import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import QRCode from 'qrcode';
import {
  Appointment,
  CitizenCoverageDetail,
  CitizenProfile,
  ClinicMessage,
  Hospital,
  HospitalPatientSummary,
  HospitalReferral,
  MohPortalService,
  PortalOverview,
} from './services/moh-portal.service';

export interface HospitalTenant {
  id: string;
  code: string;
  initials: string;
  name: string;
  tier: string;
  license: string;
  reg: string;
  color: string;
  logoType: 'shield' | 'heart' | 'clinic' | 'leaf';
}

type TabKey = 'queue' | 'ekyc' | 'referrals' | 'integration';
type StaffRole = 'Doctor' | 'Nurse' | 'Pharmacist';

export interface StaffProfile {
  role: StaffRole;
  labelKm: string;
  name: string;
  license: string;
  purpose: string;
  purposeKm: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly portalService = inject(MohPortalService);
  private syncTimer: ReturnType<typeof setInterval> | null = null;

  readonly presetHospitals: HospitalTenant[] = [
    {
      id: 'FACILITY-0008',
      code: 'FAC-0008',
      initials: '7M',
      name: '7 Makara Hospital',
      tier: 'Tier 2 • Referral',
      license: 'MOH-2026-0008',
      reg: 'MOC-88412',
      color: '#057a55',
      logoType: 'shield',
    },
    {
      id: 'FACILITY-0004',
      code: 'FAC-0004',
      initials: 'DP',
      name: 'Daun Penh Center',
      tier: 'Tier 1 • Health Center',
      license: 'MOH-2026-0004',
      reg: 'MOC-44109',
      color: '#0284c7',
      logoType: 'heart',
    },
    {
      id: 'FACILITY-0001',
      code: 'FAC-0001',
      initials: 'TB',
      name: 'Tonle Basak Clinic',
      tier: 'Tier 1 • Clinic',
      license: 'MOH-2026-0001',
      reg: 'MOC-10293',
      color: '#7c3aed',
      logoType: 'clinic',
    },
    {
      id: 'FACILITY-0002',
      code: 'FAC-0002',
      initials: 'CM',
      name: 'Chamkar Mon Clinic',
      tier: 'Tier 1 • Family Clinic',
      license: 'MOH-2026-0002',
      reg: 'MOC-20411',
      color: '#0d9488',
      logoType: 'leaf',
    },
    {
      id: 'FACILITY-0005',
      code: 'FAC-0005',
      initials: 'CC',
      name: 'Chey Chumneah Health',
      tier: 'Tier 1 • Health Post',
      license: 'MOH-2026-0005',
      reg: 'MOC-50819',
      color: '#e11d48',
      logoType: 'heart',
    },
    {
      id: 'FACILITY-0020',
      code: 'FAC-0020',
      initials: 'MC',
      name: 'Mean Chey Hospital',
      tier: 'Tier 2 • Referral',
      license: 'MOH-2026-0020',
      reg: 'MOC-90210',
      color: '#d97706',
      logoType: 'shield',
    },
  ];

  lang: 'en' | 'km' = 'en';
  currentHospital: HospitalTenant | null = null;
  activeTab: TabKey = 'queue';

  // Hospital Staff Roles
  readonly staffRoles: StaffProfile[] = [
    {
      role: 'Doctor',
      labelKm: 'វេជ្ជបណ្ឌិត',
      name: 'Dr. KEO Sophea',
      license: 'MD-2026-0081',
      purpose: 'Patient Care',
      purposeKm: 'ពិនិត្យ និងព្យាបាលអ្នកជំងឺ',
    },
    {
      role: 'Nurse',
      labelKm: 'គិលានុបដ្ឋាក',
      name: 'Nurse SOK Linda',
      license: 'RN-2026-0412',
      purpose: 'Check-In & Vitals',
      purposeKm: 'ទទួលភ្ញៀវ និងវាស់សញ្ញាជីវិត',
    },
    {
      role: 'Pharmacist',
      labelKm: 'ឱសថការី',
      name: 'Pharm. CHAN Vuthy',
      license: 'PH-2026-0194',
      purpose: 'Give Medicine',
      purposeKm: 'ផ្តល់ថ្នាំតាមវេជ្ជបញ្ជា',
    },
  ];
  staffRole: StaffRole = 'Doctor';
  bleBeaconId = 'Desk Bluetooth';

  // e-KYB Registration
  ekybName = '';
  ekybLicense = '';
  ekybReg = '';

  // Live Data
  overview: PortalOverview | null = null;
  lastSyncedAt = '';
  toastMsg = '';

  // Queue Filters
  queueSearch = '';
  queueFilter = 'ALL';

  // Patient Care Modes: Local Hospital Patients vs Transferred From Other Hospitals
  patientCareMode: 'local' | 'transfer' = 'local';
  searchIdType: 'ALL' | 'NID' | 'NSSF' | 'IDPOOR' | 'HEALTH_ID' = 'ALL';

  // Patient e-KYC + Clinical Forms
  ekycQuery = 'PERSON-0001';
  ekycPatient: CitizenProfile | null = null;
  ekycCoverage: CitizenCoverageDetail | null = null;
  matchedByLabel = '';
  ekycLoading = false;
  ekycError = '';

  // Patient-Controlled Consent Gate (Hospital cannot see sensitive data until patient unlocks)
  consentUnlocked = false;
  consentMethod: 'fingerprint' | 'qr' | null = null;
  fpModalOpen = false;
  qrModalOpen = false;
  qrSessionCode = 'CAMDX-8492';
  qrDataUrl = '';

  recTitle = '';
  recNote = '';
  labName = '';
  labResult = '';
  rxName = '';
  rxDose = '1 tablet';

  // Walk-In Intake Modal
  intakeOpen = false;
  intakeHealthId = '';
  intakeFullName = '';
  intakeBlood = 'O+';
  intakeCoverage = 'NSSF Member';
  intakeDiagnosis = '';

  // Chat Modal
  chatAppt: Appointment | null = null;
  chatMessages: ClinicMessage[] = [];
  chatInput = '';

  // Bed Capacity Editor
  editBeds = 18;
  editWait = '~15 min';

  ngOnInit(): void {
    try {
      const savedLang = localStorage.getItem('camhealth_portal_lang');
      if (savedLang === 'km' || savedLang === 'en') {
        this.lang = savedLang;
      }
      const hParam = new URLSearchParams(window.location.search).get('hospital');
      if (hParam) {
        const match = this.presetHospitals.find((h) => h.id === hParam || h.code === hParam);
        if (match) {
          this.enterPortal(match);
        }
      }
    } catch {
      // ignore URL query errors
    }
    this.syncTimer = setInterval(() => {
      if (this.currentHospital) {
        this.loadOverview();
      }
    }, 3000);
  }

  ngOnDestroy(): void {
    if (this.syncTimer) clearInterval(this.syncTimer);
  }

  enterPortal(hospital: HospitalTenant): void {
    this.currentHospital = hospital;
    this.activeTab = 'queue';
    this.loadOverview();
    this.verifyPatientEkyc('PERSON-0001');
  }

  submitEkyb(): void {
    const name = this.ekybName.trim();
    const license = this.ekybLicense.trim();
    const reg = this.ekybReg.trim();
    if (!name || !license || !reg) return;
    const initials = name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || 'H')
      .join('');
    this.enterPortal({
      id: 'FACILITY-0001',
      code: 'NEW-CLINIC',
      initials,
      name,
      tier: 'e-KYB Verified',
      license,
      reg,
      color: '#0f766e',
      logoType: 'leaf',
    });
    this.ekybName = '';
    this.ekybLicense = '';
    this.ekybReg = '';
    this.showToast(`e-KYB Verified: ${name}`);
  }

  leavePortal(): void {
    this.currentHospital = null;
    this.overview = null;
  }

  loadOverview(): void {
    if (!this.currentHospital) return;
    this.portalService.getOverview(this.currentHospital.id).subscribe({
      next: (data) => {
        this.overview = data;
        const fac = this.activeFacility;
        if (fac) {
          this.editBeds = fac.availableBeds;
          this.editWait = fac.waitTime;
        }
        // Auto-unlock if the patient's phone camera scanned our QR code
        if (this.qrModalOpen && !this.consentUnlocked && data.auditLogs?.length) {
          const matched = data.auditLogs.some((l) =>
            (l.detail || '').includes(this.qrSessionCode) ||
            (l.hospitalTitle || '').includes(this.qrSessionCode)
          );
          if (matched) {
            this.confirmQrUnlock();
          }
        }
        this.lastSyncedAt = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
      },
      error: () => {
        this.lastSyncedAt = 'Offline';
      },
    });
  }

  get activeFacility(): Hospital | undefined {
    if (!this.overview || !this.currentHospital) return undefined;
    return (
      this.overview.hospitals.find((h) => h.id === this.currentHospital!.id) ??
      this.overview.hospitals[0]
    );
  }

  get filteredAppointments(): Appointment[] {
    const appts = this.overview?.appointments ?? [];
    const term = this.queueSearch.trim().toLowerCase();
    return appts.filter((a) => {
      if (this.queueFilter !== 'ALL' && a.status !== this.queueFilter) return false;
      if (!term) return true;
      return (
        a.memberName.toLowerCase().includes(term) ||
        a.doctor.toLowerCase().includes(term) ||
        a.queueNumber.toLowerCase().includes(term)
      );
    });
  }

  handleCheckIn(a: Appointment): void {
    this.portalService.toggleCheckIn(a.id, !a.checkedIn).subscribe({
      next: () => {
        this.showToast(`${a.queueNumber} Check-In synced`);
        this.loadOverview();
      },
    });
  }

  handleStatus(a: Appointment, status: string): void {
    this.portalService.updateAppointmentStatus(a.id, { status }).subscribe({
      next: () => {
        this.showToast(`${a.queueNumber} → ${status}`);
        this.loadOverview();
      },
    });
  }

  callNextPatient(): void {
    const next = (this.overview?.appointments ?? []).find((a) => a.status === 'Confirmed');
    if (!next) {
      this.showToast('No waiting patients');
      return;
    }
    this.portalService.toggleCheckIn(next.id, true).subscribe({
      next: () => {
        this.portalService
          .updateAppointmentStatus(next.id, {
            status: 'Doctor Updated',
            note: `Now serving • ${next.room || 'Room 102'}`,
          })
          .subscribe({
            next: () => {
              this.showToast(`Called ${next.queueNumber} (${next.memberName})`);
              this.loadOverview();
            },
          });
      },
    });
  }

  openEkycFor(memberId: string): void {
    this.activeTab = 'ekyc';
    this.ekycQuery = memberId || 'PERSON-0001';
    this.verifyPatientEkyc(this.ekycQuery);
  }

  getPatientAvatar(p: CitizenProfile | null): string {
    if (!p) return '/avatars/female.jpg';
    if (p.id === 'mother') return '/avatars/mother.jpg';
    if (p.id === 'child') return '/avatars/child.jpg';
    if ((p.gender || '').toLowerCase().startsWith('f')) return '/avatars/female.jpg';
    return '/avatars/male.jpg';
  }

  getNextVisitLabel(p: CitizenProfile | null): string {
    if (!p) return 'No scheduled visit';
    const appts = this.overview?.appointments ?? [];
    const match = appts.find(
      (a) =>
        a.memberId === p.id ||
        a.memberName.toLowerCase() === p.name.toLowerCase()
    );
    if (match) {
      return `${match.dateLabel} • ${match.time}`;
    }
    return 'Walk-in / Today';
  }

  get searchPlaceholder(): string {
    switch (this.searchIdType) {
      case 'NID':
        return this.t('Enter National ID Card (e.g., ASSIGNED-ID-0001)', 'បញ្ចូលលេខអត្តសញ្ញាណប័ណ្ណ (ឧ. ASSIGNED-ID-0001)');
      case 'NSSF':
        return this.t('Enter NSSF ID (e.g., COVERAGE-REF-0002)', 'បញ្ចូលលេខបណ្ណ ប.ស.ស. (ឧ. COVERAGE-REF-0002)');
      case 'IDPOOR':
        return this.t('Enter IDPoor Card (e.g., HOUSEHOLD-0001)', 'បញ្ចូលលេខបណ្ណក្រីក្រ (ឧ. HOUSEHOLD-0001)');
      case 'HEALTH_ID':
        return this.t('Enter Health ID (e.g., PERSON-0001)', 'បញ្ចូលលេខសុខភាព (ឧ. PERSON-0001)');
      default:
        return this.t('Search by ID Card, NSSF, IDPoor, or Name...', 'ស្វែងរកតាមអត្តសញ្ញាណប័ណ្ណ ប.ស.ស. បណ្ណក្រីក្រ ឬឈ្មោះ...');
    }
  }

  get localPatients(): HospitalPatientSummary[] {
    const patients = this.overview?.patients ?? [];
    if (!this.currentHospital) return patients;
    const myName = this.currentHospital.name.toLowerCase();
    const myShort = myName.split(' ')[0];
    const appts = this.overview?.appointments ?? [];
    return patients.filter((p) => {
      const inHistory = (p.visitedHospitals ?? []).some(
        (vh) => vh.toLowerCase().includes(myShort) || vh.toLowerCase() === myName
      );
      const inAppts = appts.some((a) => a.memberId === p.id || a.memberName === p.name);
      return inHistory || inAppts;
    });
  }

  get transferReferrals(): HospitalReferral[] {
    const refs = this.overview?.referrals ?? [];
    if (!this.currentHospital) return refs;
    const myId = this.currentHospital.id;
    const myShort = this.currentHospital.name.toLowerCase().split(' ')[0];
    const matching = refs.filter(
      (r) =>
        r.toHospitalId === myId ||
        r.toHospitalName.toLowerCase().includes(myShort) ||
        r.fromHospitalId !== myId
    );
    return matching.length > 0 ? matching : refs;
  }

  get transferPatients(): HospitalPatientSummary[] {
    const patients = this.overview?.patients ?? [];
    const refHealthIds = new Set(this.transferReferrals.map((r) => r.healthId));
    if (!this.currentHospital) return patients.filter((p) => !refHealthIds.has(p.healthId));
    const myShort = this.currentHospital.name.toLowerCase().split(' ')[0];
    return patients.filter(
      (p) =>
        !refHealthIds.has(p.healthId) &&
        (p.visitedHospitals ?? []).some((vh) => !vh.toLowerCase().includes(myShort))
    );
  }

  getOriginHospital(p: CitizenProfile | null): string {
    if (!p) return 'CamHealth Hub';
    const refMatch = this.transferReferrals.find((r) => r.healthId === p.healthId);
    if (refMatch) return refMatch.fromHospitalName;
    const myShort = (this.currentHospital?.name || '').toLowerCase().split(' ')[0];
    const other = (p.visitedHospitals ?? []).find((vh) => !myShort || !vh.toLowerCase().includes(myShort));
    return other || p.visitedHospitals?.[0] || 'CamHealth Hub';
  }

  isTransferredPatient(p: CitizenProfile | null): boolean {
    if (!p || !this.currentHospital) return false;
    const myShort = this.currentHospital.name.toLowerCase().split(' ')[0];
    return (p.visitedHospitals ?? []).some((vh) => !vh.toLowerCase().includes(myShort));
  }

  private resolveUniversalId(raw: string): { resolved: string; badge: string } {
    const q = raw.trim();
    const qLower = q.toLowerCase();
    const qUpper = q.toUpperCase();

    // Check CamDX Social Protection NSSF Coverages
    const nssfList = this.overview?.socialProtection?.nssfCoverages ?? [];
    for (const c of nssfList) {
      if (
        c.program_record_ref?.toLowerCase() === qLower ||
        c.id?.toLowerCase() === qLower
      ) {
        return { resolved: c.person_id, badge: `Matched NSSF ID (${qUpper})` };
      }
    }

    // Check CamDX Social Protection IDPoor Coverages
    const idPoorList = this.overview?.socialProtection?.idPoorCoverages ?? [];
    for (const c of idPoorList) {
      if (
        c.program_record_ref?.toLowerCase() === qLower ||
        c.household_id?.toLowerCase() === qLower ||
        c.id?.toLowerCase() === qLower
      ) {
        const digits = (c.household_id || '').replace(/\D+/g, '');
        const pid = digits ? `PERSON-${digits.padStart(4, '0')}` : 'PERSON-0001';
        return { resolved: pid, badge: `Matched IDPoor (${c.household_id})` };
      }
    }

    // Check Payment Refs
    const pays = this.overview?.socialProtection?.nssfPaymentStatuses ?? [];
    for (const pay of pays) {
      if (pay.payment_ref?.toLowerCase() === qLower) {
        return { resolved: pay.person_id, badge: `Matched NSSF Payment (${pay.payment_ref})` };
      }
    }

    // Check Local Patients (National ID, Health ID, Name)
    const patients = this.overview?.patients ?? [];
    for (const pt of patients) {
      if (pt.nationalId?.toLowerCase() === qLower) {
        return { resolved: pt.healthId, badge: `Matched National ID (${pt.nationalId})` };
      }
      if (pt.healthId?.toLowerCase() === qLower) {
        return { resolved: pt.healthId, badge: `Matched Health ID (${pt.healthId})` };
      }
    }

    // Legacy Cambodian ID shortcuts
    if (q === '010294857') return { resolved: 'PERSON-0001', badge: 'Matched National ID' };
    if (q === '010011234') return { resolved: 'PERSON-0116', badge: 'Matched National ID' };

    return { resolved: q, badge: this.searchIdType !== 'ALL' ? `Search (${this.searchIdType})` : '' };
  }

  openTransferPatient(query: string, badgeText?: string): void {
    this.patientCareMode = 'transfer';
    this.activeTab = 'ekyc';
    this.ekycQuery = query;
    this.verifyPatientEkyc(query, badgeText);
  }

  verifyPatientEkyc(query: string, customBadge?: string): void {
    if (!this.currentHospital) return;
    const raw = query.trim();
    if (!raw) return;
    this.ekycLoading = true;
    this.ekycError = '';
    this.ekycCoverage = null;
    this.consentUnlocked = false;
    this.consentMethod = null;

    const { resolved, badge } = this.resolveUniversalId(raw);
    this.matchedByLabel = customBadge || badge;

    this.portalService
      .lookupCitizen(resolved, this.currentHospital.name, `${this.currentHospital.name} Desk`)
      .subscribe({
        next: (p) => {
          this.ekycPatient = p;
          this.ekycLoading = false;
          if (p.healthId?.startsWith('PERSON-')) {
            this.portalService.getCitizenCoverage(p.healthId).subscribe({
              next: (cov) => (this.ekycCoverage = cov),
              error: () => (this.ekycCoverage = null),
            });
          }
        },
        error: () => {
          this.ekycPatient = null;
          this.ekycLoading = false;
          this.ekycError = `No citizen matched "${raw}". Try National ID (ASSIGNED-ID-0001), NSSF (COVERAGE-REF-0002), IDPoor (HOUSEHOLD-0001), or Health ID (PERSON-0001).`;
        },
      });
  }

  unlockWithFingerprint(): void {
    this.fpModalOpen = true;
  }

  confirmFingerprintUnlock(): void {
    this.fpModalOpen = false;
    this.consentUnlocked = true;
    this.consentMethod = 'fingerprint';
    this.showToast('👆 Hardware Fingerprint Verified — 15-min Clinical Access Granted');
  }

  get activeStaff(): StaffProfile {
    return this.staffRoles.find((r) => r.role === this.staffRole) ?? this.staffRoles[0];
  }

  get canViewDoctorNotes(): boolean {
    return this.staffRole === 'Doctor';
  }

  get canViewLabs(): boolean {
    return this.staffRole === 'Doctor';
  }

  get canViewMeds(): boolean {
    return this.staffRole === 'Doctor' || this.staffRole === 'Pharmacist';
  }

  setLang(next: 'en' | 'km'): void {
    this.lang = next;
    try {
      localStorage.setItem('camhealth_portal_lang', next);
    } catch {
      // ignore
    }
  }

  t(en: string, km: string): string {
    return this.lang === 'km' ? km : en;
  }

  roleLabel(role: StaffRole): string {
    if (this.lang === 'en') return role;
    return this.staffRoles.find((r) => r.role === role)?.labelKm || role;
  }

  statusLabel(status: string): string {
    if (this.lang === 'en') return status;
    switch (status) {
      case 'Confirmed': return 'បានបញ្ជាក់';
      case 'Doctor Updated': return 'កំពុងហៅ';
      case 'Completed': return 'បានបញ្ចប់';
      case 'Pending': return 'រង់ចាំ';
      case 'Accepted': return 'បានទទួល';
      case 'Declined': return 'បដិសេធ';
      default: return status;
    }
  }

  setStaffRole(role: StaffRole): void {
    this.staffRole = role;
    this.showToast(
      this.t(
        `Signed in as ${this.activeStaff.name} (${role})`,
        `កំពុងប្រើប្រាស់ក្នុងនាម ${this.activeStaff.name} (${this.roleLabel(role)})`
      )
    );
  }

  async openQrUnlock(): Promise<void> {
    const codeNum = Math.floor(1000 + Math.random() * 9000);
    this.qrSessionCode = 'CAMDX-' + codeNum;
    this.bleBeaconId = `${this.currentHospital?.name || 'Hospital'} • < 2m`;
    const payload = `CAMHEALTH-CONSENT|${this.currentHospital?.name || 'Hospital'}|${this.qrSessionCode}|${this.bleBeaconId}|${this.staffRole}`;
    try {
      this.qrDataUrl = await QRCode.toDataURL(payload, {
        width: 220,
        margin: 1,
        color: { dark: '#0f2744', light: '#ffffff' },
      });
    } catch {
      this.qrDataUrl = '';
    }
    this.qrModalOpen = true;
  }

  confirmQrUnlock(): void {
    this.qrModalOpen = false;
    this.consentUnlocked = true;
    this.consentMethod = 'qr';
    this.showToast(
      this.t(
        `QR & Nearby Bluetooth Verified • ${this.staffRole} Access Granted (15 min)`,
        `បានផ្ទៀងផ្ទាត់ QR និង Bluetooth នៅជិត • អនុញ្ញាតឱ្យ${this.roleLabel(this.staffRole)}មើល (១៥ នាទី)`
      )
    );
  }

  lockPatientData(): void {
    this.consentUnlocked = false;
    this.consentMethod = null;
    this.showToast('🔒 Patient Sensitive Records Locked');
  }

  addRecord(): void {
    if (!this.ekycPatient || !this.recTitle.trim() || !this.currentHospital) return;
    const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    this.portalService
      .addMedicalRecord(this.ekycPatient.id, {
        title: this.recTitle.trim(),
        doctor: 'Dr. Attending',
        hospital: this.currentHospital.name,
        date: today,
        note: this.recNote.trim() || 'Recorded at hospital desk',
      })
      .subscribe({
        next: () => {
          this.recTitle = '';
          this.recNote = '';
          this.showToast('Clinical Record saved & synced');
          this.verifyPatientEkyc(this.ekycPatient!.healthId);
        },
      });
  }

  orderLab(): void {
    if (!this.ekycPatient || !this.labName.trim() || !this.currentHospital) return;
    const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    this.portalService
      .addLabReport(this.ekycPatient.id, {
        name: this.labName.trim(),
        date: today,
        result: this.labResult.trim() || 'Pending',
        status: 'Normal',
        hospital: this.currentHospital.name,
      })
      .subscribe({
        next: () => {
          this.labName = '';
          this.labResult = '';
          this.showToast('Lab Order synced');
          this.verifyPatientEkyc(this.ekycPatient!.healthId);
        },
      });
  }

  issueRx(): void {
    if (!this.ekycPatient || !this.rxName.trim() || !this.currentHospital) return;
    this.portalService
      .addPrescription(this.ekycPatient.id, {
        name: this.rxName.trim(),
        dose: this.rxDose.trim() || '1 tablet',
        schedule: 'After meals',
        refills: '2',
        hospital: this.currentHospital.name,
      })
      .subscribe({
        next: () => {
          this.rxName = '';
          this.showToast('e-Prescription issued & synced');
          this.verifyPatientEkyc(this.ekycPatient!.healthId);
        },
      });
  }

  submitWalkIn(): void {
    if (!this.currentHospital) return;
    if (!this.intakeHealthId.trim() && !this.intakeFullName.trim()) return;
    this.portalService
      .registerPatientVisit({
        healthIdOrNationalId: this.intakeHealthId.trim(),
        fullName: this.intakeFullName.trim(),
        blood: this.intakeBlood,
        coverage: this.intakeCoverage,
        hospitalId: this.currentHospital.id,
        diagnosis: this.intakeDiagnosis.trim() || 'General Consultation',
        doctor: 'Dr. Attending',
        note: 'Walk-in desk registration',
      })
      .subscribe({
        next: (p) => {
          this.intakeOpen = false;
          this.intakeHealthId = '';
          this.intakeFullName = '';
          this.intakeDiagnosis = '';
          this.ekycPatient = p;
          this.activeTab = 'ekyc';
          this.showToast(`Registered ${p.name}`);
          this.loadOverview();
        },
      });
  }

  openChat(a: Appointment): void {
    this.chatAppt = a;
    this.portalService.getMessages(a.id).subscribe({
      next: (msgs) => (this.chatMessages = msgs),
    });
  }

  sendChat(): void {
    if (!this.chatAppt || !this.chatInput.trim()) return;
    const text = this.chatInput.trim();
    this.chatInput = '';
    this.portalService.sendClinicMessage(this.chatAppt.id, text).subscribe({
      next: (msgs) => {
        this.chatMessages = msgs;
        this.showToast('Message sent to Phone App');
      },
    });
  }

  saveCapacity(): void {
    const fac = this.activeFacility;
    if (!fac) return;
    this.portalService
      .updateHospitalCapacity(fac.id, {
        availableBeds: this.editBeds,
        waitTime: this.editWait,
        referralStatus: fac.referralStatus || 'Open',
      })
      .subscribe({
        next: () => {
          this.showToast('Beds & wait time updated');
          this.loadOverview();
        },
      });
  }

  handleReferral(r: HospitalReferral, status: 'Accepted' | 'Declined' | 'Completed'): void {
    this.portalService.respondReferral(r.id, status).subscribe({
      next: () => {
        this.showToast(`Referral → ${status}`);
        this.loadOverview();
      },
    });
  }

  private showToast(msg: string): void {
    this.toastMsg = msg;
    setTimeout(() => {
      if (this.toastMsg === msg) this.toastMsg = '';
    }, 3000);
  }

  get mohHubUrl(): string {
    const isLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    return isLocal ? 'http://localhost:4200' : 'https://camhealth-portal.onrender.com';
  }
}
