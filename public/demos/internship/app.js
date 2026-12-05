/*
 * Web port of the Internship Admin System (Java Swing, NetBeans).
 * https://github.com/Luis-is-coder/InternshipSystem
 *
 * Each class below mirrors a file in src/memberB/ (plus src/MainMenu.java).
 * Methods and messages are kept as close to the Java as JavaScript allows,
 * so the demo behaves like the desktop app.
 */
(function () {
  'use strict';

  const SAVE_KEY = 'demo:internship:internship_data.dat';

  /* ===================== Java helpers ===================== */

  // Double.parseDouble: trims, accepts Java float literals, throws on anything else.
  function parseDouble(s) {
    const t = String(s).trim();
    if (!/^[+-]?(NaN|Infinity|((\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)[fFdD]?)$/.test(t)) throw new NumberFormatException(s);
    return Number(t.replace(/[fFdD]$/, ''));
  }
  // Integer.parseInt: no trimming of inner spaces, 32-bit range.
  function parseInt32(s) {
    if (!/^[+-]?\d+$/.test(s)) throw new NumberFormatException(s);
    const n = Number(s);
    if (n > 2147483647 || n < -2147483648) throw new NumberFormatException(s);
    return n;
  }
  class NumberFormatException extends Error {}
  // String.valueOf(double)
  const doubleToString = (v) => (Number.isInteger(v) && Math.abs(v) < 1e7 ? v.toFixed(1) : String(v));
  const fmt1 = (v) => v.toFixed(1);
  const isBlank = (s) => s == null || String(s).trim() === '';
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  /* ===================== Company.java ===================== */

  class Company {
    constructor(companyName, allowance, contactPerson) {
      this.companyName = companyName; this.allowance = allowance; this.contactPerson = contactPerson;
    }
    getCompanyName() { return this.companyName; }
    getAllowance() { return this.allowance; }
    getContactPerson() { return this.contactPerson; }
  }

  /* ===================== Student.java ===================== */

  class Student {
    constructor(studentID, name, course, company, internshipRole, allowance, weeksAssessed, marks, numRatings) {
      this.studentID = studentID; this.name = name; this.course = course; this.company = company;
      this.internshipRole = internshipRole; this.allowance = allowance;
      this.weeksAssessed = []; this.marks = []; this.ratingDates = [];
      for (let i = 0; i < numRatings; i++) {
        this.weeksAssessed.push(weeksAssessed[i]);
        this.marks.push(marks[i]);
        this.ratingDates.push('Imported');
      }
    }
    getStudentID() { return this.studentID; }
    getName() { return this.name; }
    getCourse() { return this.course; }
    getCompany() { return this.company; }
    getAllowance() { return this.allowance; }
    getInternshipRole() { return this.internshipRole; }
    getNumRatings() { return this.weeksAssessed.length; }
    getWeeksAssessed() { return this.weeksAssessed.slice(); }
    getMarks() { return this.marks.slice(); }
    getRatingDates() { return this.ratingDates.slice(); }

    addRating(weeks, mark) {
      this.weeksAssessed.push(weeks);
      this.marks.push(mark);
      this.ratingDates.push(today());
    }
    toGradePoint(mark) {
      if (mark >= 80) return 4;
      if (mark >= 70) return 3;
      if (mark >= 60) return 2;
      if (mark >= 50) return 1;
      return 0;
    }
    computeOverallScore() {
      let totalWeeks = 0, weightedGPTotal = 0;
      for (let i = 0; i < this.weeksAssessed.length; i++) {
        weightedGPTotal += this.toGradePoint(this.marks[i]) * this.weeksAssessed[i];
        totalWeeks += this.weeksAssessed[i];
      }
      if (totalWeeks === 0) return 0.0;
      return weightedGPTotal / totalWeeks;
    }
    getAverageMarks() {
      if (!this.marks.length) return 0.0;
      return this.marks.reduce((a, m) => a + m, 0) / this.marks.length;
    }
  }

  /* ===================== FileHandler.java ===================== */

  const FileHandler = {
    async loadData() {
      const saved = this.loadFromSerializedFile();
      if (saved != null) return saved;
      return this.loadFromTextFile();
    },

    // Reads company and student data from internships.txt
    async loadFromTextFile() {
      const result = { companies: [], students: [] };
      let text;
      try {
        const r = await fetch('internships.txt');
        if (!r.ok) return result;
        text = await r.text();
      } catch (e) { return result; }
      try {
        const lines = text.split(/\r?\n/);
        let ln = 0;
        const readLine = () => { if (ln >= lines.length) throw new Error('EOF'); return lines[ln++]; };
        const numCompanies = parseInt32(readLine().trim());
        const companies = [];
        for (let i = 0; i < numCompanies; i++) {
          const p = readLine().split(';');
          companies.push(new Company(p[0].trim(), parseDouble(p[2].trim()), p[1].trim()));
        }
        const numStudents = parseInt32(readLine().trim());
        const students = [];
        for (let i = 0; i < numStudents; i++) {
          const p = readLine().split(';');
          const course = p[0].trim(), studentID = p[1].trim(), name = p[2].trim(), companyName = p[3].trim(), role = p[4].trim();
          const numRatings = parseInt32(p[5].trim());
          const company = findCompany(companies, companyName);
          const allowance = company != null ? company.getAllowance() : 0.0;
          const weeks = [], marks = [];
          let idx = 6;
          for (let r = 0; r < numRatings; r++) { weeks[r] = parseInt32(p[idx++].trim()); marks[r] = parseInt32(p[idx++].trim()); }
          students.push(new Student(studentID, name, course, company, role, allowance, weeks, marks, numRatings));
        }
        result.companies = companies; result.students = students;
        return result;
      } catch (e) {
        console.error('Error reading internships.txt: ' + e.message);
        return { companies: [], students: [] };
      }
    },

    // ObjectOutputStream → localStorage. Companies are written once and students refer
    // to them by name, like the shared references Java serialization keeps.
    saveToSerializedFile(companies, students) {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({
          companies: companies.map(c => ({ companyName: c.companyName, allowance: c.allowance, contactPerson: c.contactPerson })),
          students: students.map(s => ({
            studentID: s.studentID, name: s.name, course: s.course, company: s.company.companyName, internshipRole: s.internshipRole,
            allowance: s.allowance, weeksAssessed: s.weeksAssessed, marks: s.marks, ratingDates: s.ratingDates,
          })),
        }));
        return true;
      } catch (e) {
        console.error('Error saving data: ' + e.message);
        return false;
      }
    },

    loadFromSerializedFile() {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      try {
        const d = JSON.parse(raw);
        const companies = d.companies.map(c => new Company(c.companyName, c.allowance, c.contactPerson));
        const students = d.students.map(s => {
          const st = new Student(s.studentID, s.name, s.course, findCompany(companies, s.company), s.internshipRole, s.allowance, [], [], 0);
          st.weeksAssessed = s.weeksAssessed; st.marks = s.marks; st.ratingDates = s.ratingDates;
          return st;
        });
        return { companies, students };
      } catch (e) {
        console.error('Error loading saved data: ' + e.message);
        return null;
      }
    },
  };

  function findCompany(companies, name) {
    for (const c of companies) if (c != null && c.getCompanyName().toLowerCase() === String(name).toLowerCase()) return c;
    return null;
  }

  /* ===================== InternshipManagement.java ===================== */
  // Methods return null on success or an error message.

  class InternshipManagement {
    async init() {
      const result = await FileHandler.loadData();
      this.companies = result.companies;
      this.students = result.students;
      this.currentStudent = null;
      this.pendingWeeks = [];
      this.pendingMarks = [];
      return this;
    }
    getCompanies() { return this.companies.slice(); }
    getStudents() { return this.students.slice(); }
    getCurrentStudent() { return this.currentStudent; }

    createStudentRecord(name, studentID, course, companyName, role, allowance) {
      if (isBlank(name)) return 'Student name cannot be empty.';
      if (!/^[A-Za-z ]+$/.test(name.trim())) return 'Student name must contain letters and spaces only.';
      if (isBlank(studentID)) return 'Student ID cannot be empty.';
      if (!/^P\d{7}$/.test(studentID.trim())) return "Student ID must start with 'P' followed by exactly 7 digits (e.g. P1234567).";
      if (isBlank(course)) return 'Course cannot be empty.';
      if (isBlank(role)) return 'Internship role cannot be empty.';
      if (this.findStudentIndex(studentID.trim()) !== -1) return 'Student ID "' + studentID.trim() + '" already exists.';
      const company = this.findCompany(companyName);
      if (company == null) return 'Company "' + companyName + '" not found. Check the company list.';
      if (allowance < 0) return 'Allowance cannot be negative.';

      const newStudent = new Student(studentID.trim(), name.trim(), course.trim(), company, role.trim(), allowance, [], [], 0);
      for (let i = 0; i < this.pendingWeeks.length; i++) newStudent.addRating(this.pendingWeeks[i], this.pendingMarks[i]);
      this.pendingWeeks = []; this.pendingMarks = [];
      this.students.push(newStudent);
      this.currentStudent = newStudent;
      return null;
    }
    addRatingToCurrentStudent(weeksAssessed, marks) {
      if (this.currentStudent == null) return 'No student selected. Create or search for a student first.';
      if (weeksAssessed <= 0) return 'Weeks assessed must be greater than 0.';
      if (marks < 0 || marks > 100) return 'Marks must be between 0 and 100.';
      this.currentStudent.addRating(weeksAssessed, marks);
      return null;
    }
    addPendingRating(weeksAssessed, marks) {
      if (weeksAssessed <= 0) return 'Weeks assessed must be greater than 0.';
      if (marks < 0 || marks > 100) return 'Marks must be between 0 and 100.';
      this.pendingWeeks.push(weeksAssessed);
      this.pendingMarks.push(marks);
      return null;
    }
    getPendingWeeks() { return this.pendingWeeks.slice(); }
    getPendingMarks() { return this.pendingMarks.slice(); }
    getPendingAverageMarks() {
      if (!this.pendingMarks.length) return 0.0;
      return this.pendingMarks.reduce((a, m) => a + m, 0) / this.pendingMarks.length;
    }
    searchStudents(keyword, searchById) {
      if (isBlank(keyword)) return [];
      const key = keyword.trim().toLowerCase();
      return this.students.filter(s => (searchById ? s.getStudentID() : s.getName()).toLowerCase().includes(key));
    }
    selectStudent(s) { this.currentStudent = s; this.pendingWeeks = []; this.pendingMarks = []; }
    clearSelection() { this.currentStudent = null; this.pendingWeeks = []; this.pendingMarks = []; }
    getCompanyAllowance(companyName) {
      const c = this.findCompany(companyName);
      return c != null ? c.getAllowance() : -1;
    }
    deleteCurrentStudent() {
      if (this.currentStudent == null) return 'No student selected. Search for a student first.';
      const idx = this.students.indexOf(this.currentStudent);
      if (idx === -1) return 'Student not found in records.';
      this.students.splice(idx, 1);
      this.currentStudent = null;
      return null;
    }
    saveData() { return FileHandler.saveToSerializedFile(this.getCompanies(), this.getStudents()); }
    findCompany(name) {
      if (name == null) return null;
      const t = String(name).trim().toLowerCase();
      return this.companies.find(c => c.getCompanyName().toLowerCase() === t) || null;
    }
    findStudentIndex(studentID) {
      return this.students.findIndex(s => s.getStudentID().toLowerCase() === studentID.toLowerCase());
    }
  }

  /* ===================== SoundManager.java ===================== */
  // Sine tones with a 50 ms fade-out at 25% volume, played in sequence.

  const SoundManager = (() => {
    let ctx = null;
    const enabled = () => document.getElementById('soundToggle').checked;
    function play(notes) {
      if (!enabled()) return;
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        let t = ctx.currentTime + 0.01;
        for (const [freq, ms] of notes) {
          const dur = ms / 1000;
          const osc = ctx.createOscillator(), gain = ctx.createGain();
          osc.type = 'sine'; osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.25, t);
          gain.gain.setValueAtTime(0.25, t + Math.max(0, dur - 0.05));
          gain.gain.linearRampToValueAtTime(0.0001, t + dur);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t); osc.stop(t + dur);
          t += dur;
        }
      } catch (e) { /* no audio device: ignored, like LineUnavailableException */ }
    }
    return {
      playSuccess: () => play([[523, 100], [784, 180]]),
      playError: () => play([[330, 120], [220, 220]]),
      playDelete: () => play([[440, 100], [330, 180]]),
      playClick: () => play([[900, 55]]),
      playStartup: () => play([[523, 120], [659, 120], [784, 120], [1047, 300]]),
      playGoodbye: () => play([[784, 150], [659, 150], [523, 150], [392, 350]]),
    };
  })();

  /* ===================== JOptionPane ===================== */

  const $ = (id) => document.getElementById(id);
  const JOptionPane = {
    YES_OPTION: 0, NO_OPTION: 1, CANCEL_OPTION: 2, CLOSED_OPTION: -1,
    show(message, title, kind, buttons) {
      return new Promise(resolve => {
        const dlg = $('dialog');
        $('dlgTitle').textContent = title;
        $('dlgText').textContent = message;
        $('dlgIcon').className = 'dlg-icon ' + kind;
        const box = $('dlgButtons');
        box.innerHTML = '';
        const prevFocus = document.activeElement;
        const close = (v) => { dlg.hidden = true; document.removeEventListener('keydown', onKey, true); if (prevFocus && prevFocus.focus) prevFocus.focus(); resolve(v); };
        const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(buttons.length > 1 ? JOptionPane.CLOSED_OPTION : 0); } };
        buttons.forEach(([label, value], i) => {
          const b = document.createElement('button');
          b.className = 'sbtn'; b.textContent = label;
          b.addEventListener('click', () => close(value));
          box.appendChild(b);
          if (i === 0) setTimeout(() => b.focus(), 0);
        });
        document.addEventListener('keydown', onKey, true);
        dlg.hidden = false;
      });
    },
    showMessageDialog(message, title, kind) { return this.show(message, title, kind, [['OK', 0]]); },
    showConfirmDialog(message, title) {
      return this.show(message, title, 'question', [['Yes', this.YES_OPTION], ['No', this.NO_OPTION], ['Cancel', this.CANCEL_OPTION]]);
    },
  };

  /* ===================== AdminFrame.java ===================== */

  class AdminFrame {
    constructor(mgmt, onClosed) {
      this.mgmt = mgmt;
      this.onClosed = onClosed;
      this.lastSearchResults = [];
      this.ratingSort = null; // { col, dir } for tblRatingHistory's row sorter
      this.el = $('adminFrame');
      this.bind();
      SoundManager.playStartup();

      const cbo = $('cboCompany');
      cbo.innerHTML = '';
      for (const c of mgmt.getCompanies()) cbo.add(new Option(c.getCompanyName(), c.getCompanyName()));
      cbo.selectedIndex = mgmt.getCompanies().length ? 0 : -1; // JComboBox auto-selects the first item added
      $('rdoById').checked = false; $('rdoByName').checked = false; // ButtonGroup starts with nothing selected
      $('txtSearchKeyword').value = ''; $('txtRole').value = ''; $('txtAllowance').value = '';
      ['txtName', 'txtStudentID', 'txtCourse', 'txtWeeks', 'txtMarks'].forEach(id => { $(id).value = ''; });
      $('lblSearchStatus').textContent = "Enter a Student ID or Name and click 'Search'";
      $('lblAverageMarks').textContent = 'Average Marks :';
      $('tblSearchResults').tBodies[0].innerHTML = '';
      $('tblRatingHistory').tBodies[0].innerHTML = '';
      this.updateButtonStates();
      this.el.hidden = false;
    }

    bind() {
      if (this.el.dataset.bound) { this.el._frame = this; return; }
      this.el.dataset.bound = '1';
      this.el._frame = this;
      const f = () => this.el._frame;
      $('btnSearch').addEventListener('click', () => f().btnSearchActionPerformed());
      $('txtSearchKeyword').addEventListener('keydown', (e) => { if (e.key === 'Enter') f().btnSearchActionPerformed(); });
      $('btnCreate').addEventListener('click', () => f().btnCreateActionPerformed());
      $('btnAddRating').addEventListener('click', () => f().btnAddRatingActionPerformed());
      $('btnDelete').addEventListener('click', () => f().btnDeleteActionPerformed());
      $('btnNew').addEventListener('click', () => f().btnNewActionPerformed());
      $('btnExitSave1').addEventListener('click', () => f().performExitAndSave());
      $('btnWindowClose').addEventListener('click', () => f().performExitAndSave());
      $('cboCompany').addEventListener('change', () => {
        const allowance = f().mgmt.getCompanyAllowance($('cboCompany').value);
        if (allowance >= 0) $('txtAllowance').value = doubleToString(allowance);
      });
      $('tblSearchResults').tBodies[0].addEventListener('click', (e) => {
        const tr = e.target.closest('tr');
        if (tr) f().selectResultRow(tr.sectionRowIndex);
      });
      $('tblRatingHistory').tHead.addEventListener('click', (e) => {
        const th = e.target.closest('th');
        if (!th) return;
        const fr = f(), col = Number(th.dataset.col);
        fr.ratingSort = fr.ratingSort && fr.ratingSort.col === col ? { col, dir: -fr.ratingSort.dir } : { col, dir: 1 };
        fr.refreshRatingHistory();
      });
    }

    selectResultRow(row) {
      if (row >= 0 && row < this.lastSearchResults.length) {
        this.highlightRow(row);
        this.mgmt.selectStudent(this.lastSearchResults[row]);
        this.refreshStudentPanel();
      }
    }
    highlightRow(row) {
      [...$('tblSearchResults').tBodies[0].rows].forEach((tr, i) => tr.classList.toggle('selected', i === row));
    }

    refreshStudentPanel() {
      const s = this.mgmt.getCurrentStudent();
      if (s == null) { this.clearStudentPanel(); return; }
      $('txtName').value = s.getName();
      $('txtStudentID').value = s.getStudentID();
      $('txtCourse').value = s.getCourse();
      $('cboCompany').value = s.getCompany().getCompanyName();
      $('txtRole').value = s.getInternshipRole();
      $('txtAllowance').value = doubleToString(s.getAllowance());
      this.refreshRatingHistory();
      this.updateButtonStates();
    }

    gradeColor(mark) {
      if (mark >= 80) return 'rgb(0,153,0)';
      if (mark >= 70) return 'rgb(0,102,204)';
      if (mark >= 60) return 'rgb(230,150,0)';
      if (mark >= 50) return 'rgb(255,0,0)';
      return 'rgb(153,0,0)';
    }

    refreshRatingHistory() {
      const tbody = $('tblRatingHistory').tBodies[0];
      tbody.innerHTML = '';
      let rows = [];
      const s = this.mgmt.getCurrentStudent();
      if (s != null) {
        if (s.getNumRatings() === 0) { $('lblAverageMarks').textContent = 'Average Marks: -'; this.paintSortHeader(); return; }
        const w = s.getWeeksAssessed(), m = s.getMarks(), d = s.getRatingDates();
        for (let i = 0; i < w.length; i++) rows.push([w[i], m[i], d[i]]);
        $('lblAverageMarks').textContent = 'Average Marks: ' + fmt1(s.getAverageMarks());
      } else {
        const w = this.mgmt.getPendingWeeks(), m = this.mgmt.getPendingMarks();
        if (!w.length) { $('lblAverageMarks').textContent = 'Average Marks: -'; this.paintSortHeader(); return; }
        for (let i = 0; i < w.length; i++) rows.push([w[i], m[i], 'Pending']);
        $('lblAverageMarks').textContent = 'Average Marks: ' + fmt1(this.mgmt.getPendingAverageMarks());
      }
      if (this.ratingSort) {
        const { col, dir } = this.ratingSort;
        rows = rows.map((r, i) => [r, i]).sort((a, b) => {
          const x = a[0][col], y = b[0][col];
          return (x < y ? -1 : x > y ? 1 : a[1] - b[1]) * dir;
        }).map(x => x[0]);
      }
      for (const [w, m, d] of rows) {
        const tr = tbody.insertRow();
        tr.insertCell().textContent = w; tr.cells[0].className = 'num';
        const mc = tr.insertCell(); mc.textContent = m; mc.className = 'mark'; mc.style.color = this.gradeColor(m);
        tr.insertCell().textContent = d;
      }
      this.paintSortHeader();
    }
    paintSortHeader() {
      [...$('tblRatingHistory').tHead.rows[0].cells].forEach((th, i) => {
        if (this.ratingSort && this.ratingSort.col === i) th.setAttribute('aria-sort', this.ratingSort.dir > 0 ? 'ascending' : 'descending');
        else th.removeAttribute('aria-sort');
      });
    }

    clearStudentPanel() {
      $('txtName').value = ''; $('txtStudentID').value = ''; $('txtCourse').value = '';
      $('cboCompany').selectedIndex = -1;
      $('txtRole').value = ''; $('txtAllowance').value = '';
      this.refreshRatingHistory();
      this.updateButtonStates();
    }

    updateButtonStates() {
      $('btnAddRating').disabled = false;
      $('btnDelete').disabled = this.mgmt.getCurrentStudent() == null;
    }

    btnNewActionPerformed() {
      SoundManager.playClick();
      this.mgmt.clearSelection();
      this.clearStudentPanel();
      this.highlightRow(-1);
      $('lblSearchStatus').textContent = 'Ready to create a new student.';
      $('txtName').focus();
    }

    btnSearchActionPerformed() {
      const byId = $('rdoById').checked;
      this.lastSearchResults = this.mgmt.searchStudents($('txtSearchKeyword').value, byId);
      const tbody = $('tblSearchResults').tBodies[0];
      tbody.innerHTML = '';
      for (const s of this.lastSearchResults) {
        const tr = tbody.insertRow();
        [s.getStudentID(), s.getName(), s.getCourse(), s.getCompany().getCompanyName()].forEach(v => { tr.insertCell().textContent = v; });
      }
      const n = this.lastSearchResults.length;
      if (n === 0) {
        SoundManager.playError();
        this.mgmt.clearSelection(); this.clearStudentPanel();
        $('lblSearchStatus').textContent = 'No such student found.';
      } else if (n === 1) {
        SoundManager.playClick();
        this.mgmt.selectStudent(this.lastSearchResults[0]);
        this.refreshStudentPanel();
        this.highlightRow(0);
        $('lblSearchStatus').textContent = '1 student found and loaded.';
      } else {
        SoundManager.playClick();
        this.mgmt.clearSelection(); this.clearStudentPanel();
        $('lblSearchStatus').textContent = n + ' students found. Click a row to load one.';
      }
    }

    async btnCreateActionPerformed() {
      try {
        const allowance = parseDouble($('txtAllowance').value.trim());
        const cbo = $('cboCompany');
        const company = cbo.selectedIndex >= 0 ? cbo.value : null;
        const error = this.mgmt.createStudentRecord($('txtName').value, $('txtStudentID').value, $('txtCourse').value, company, $('txtRole').value, allowance);
        if (error != null) {
          SoundManager.playError();
          await JOptionPane.showMessageDialog(error, 'Error', 'error');
        } else {
          SoundManager.playSuccess();
          this.refreshStudentPanel();
          await JOptionPane.showMessageDialog('Student created successfully.', 'Success', 'info');
        }
      } catch (e) {
        if (!(e instanceof NumberFormatException)) throw e;
        SoundManager.playError();
        await JOptionPane.showMessageDialog('Allowance must be a valid number.', 'Error', 'error');
      }
    }

    async btnAddRatingActionPerformed() {
      try {
        const weeks = parseInt32($('txtWeeks').value.trim());
        const marks = parseInt32($('txtMarks').value.trim());
        const error = this.mgmt.getCurrentStudent() != null
          ? this.mgmt.addRatingToCurrentStudent(weeks, marks)
          : this.mgmt.addPendingRating(weeks, marks);
        if (error != null) {
          SoundManager.playError();
          await JOptionPane.showMessageDialog(error, 'Error', 'error');
        } else {
          SoundManager.playSuccess();
          $('txtWeeks').value = ''; $('txtMarks').value = '';
          this.refreshRatingHistory();
        }
      } catch (e) {
        if (!(e instanceof NumberFormatException)) throw e;
        SoundManager.playError();
        await JOptionPane.showMessageDialog('Weeks and marks must be valid numbers.', 'Error', 'error');
      }
    }

    async btnDeleteActionPerformed() {
      const error = this.mgmt.deleteCurrentStudent();
      if (error != null) {
        SoundManager.playError();
        await JOptionPane.showMessageDialog(error, 'Error', 'error');
      } else {
        SoundManager.playDelete();
        this.clearStudentPanel();
        this.btnSearchActionPerformed(); // refresh results so the deleted row disappears
      }
    }

    async performExitAndSave() {
      const choice = await JOptionPane.showConfirmDialog('Save changes before closing?', 'Exit');
      if (choice === JOptionPane.YES_OPTION) {
        const saved = this.mgmt.saveData();
        if (saved) {
          SoundManager.playGoodbye();
          await JOptionPane.showMessageDialog('Data saved. Goodbye!', 'Exit', 'info');
        } else {
          SoundManager.playError();
          await JOptionPane.showMessageDialog('Warning: could not save data.', 'Exit', 'warning');
        }
        this.dispose();
      } else if (choice === JOptionPane.NO_OPTION) {
        SoundManager.playClick();
        await JOptionPane.showMessageDialog('Exited without saving.', 'Exit', 'info');
        this.dispose();
      } else {
        SoundManager.playClick();
      }
    }

    dispose() {
      this.el.hidden = true;
      this.onClosed();
    }
  }

  /* ===================== MainMenu.java ===================== */

  const MainMenu = {
    show() { $('mainMenu').hidden = false; $('exited').hidden = true; },
    hide() { $('mainMenu').hidden = true; },
    async openAdmin() {
      this.hide();
      // A fresh InternshipManagement per window, which reloads saved data like the JVM would.
      const mgmt = await new InternshipManagement().init();
      new AdminFrame(mgmt, () => this.show());
    },
    async openEnquiry() {
      await JOptionPane.showMessageDialog(
        'The Internship Enquiry System (Member A) was built by a teammate, so this demo only includes the Admin System (Member B), which is Pyae Phyo\'s part.\n\nBoth systems share the same saved data file.',
        'Internship Enquiry System', 'info');
    },
    quit() { this.hide(); $('adminFrame').hidden = true; $('exited').hidden = false; },
  };

  $('btnAdmin').addEventListener('click', () => MainMenu.openAdmin());
  $('btnEnquiry').addEventListener('click', () => MainMenu.openEnquiry());
  $('btnQuit').addEventListener('click', () => MainMenu.quit());
  document.querySelector('#mainMenu .close').addEventListener('click', () => MainMenu.quit());
  $('btnRelaunch').addEventListener('click', () => MainMenu.show());

  if (window.DemoKit) {
    window.DemoKit.onReset(() => localStorage.removeItem(SAVE_KEY));
    window.DemoKit.resetTo(window.DemoKit.base + '/');
    window.DemoKit.guide(`
      <p>The original is a desktop app, so its window and dialogs are rebuilt here in HTML. The logic is ported line by line from the Java classes.</p>
      <ol>
        <li>Open <b>Internship Admin System (Member B)</b>.</li>
        <li>Choose <b>By Name</b>, search for <code>lee</code> and click a row to load a student. Add a rating (weeks + marks).</li>
        <li>Click <b>New</b> and create a student. Validation needs a letters-only name, an ID like <code>P1234567</code> and a non-negative allowance.</li>
        <li><b>Exit &amp; Save</b> persists your changes, like the app's <code>internship_data.dat</code>.</li>
      </ol>
      <p class="note">Saved data is kept in your browser. Click <b>Reset</b> to reload <code>internships.txt</code>.</p>`);
  }
})();
