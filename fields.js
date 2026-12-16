/* Guichet Demo: fields, rules and programmes. DEMONSTRATION ONLY: nothing is sent anywhere.
   Works in the browser (window.GD) and in Node (module.exports) so the rules can be unit-tested. */
(function (root) {
  'use strict';

  const CITIES = ['Casablanca', 'Rabat', 'Salé', 'Kénitra', 'Marrakech', 'Fès', 'Meknès', 'Tanger', 'Tétouan', 'Agadir', 'Oujda', 'Autre'];
  const SECTORS = ['Agriculture et agroalimentaire', 'Industrie et transformation', 'Commerce et distribution', 'Tourisme et restauration',
    'Numérique et technologies', 'Services aux entreprises', 'Artisanat', 'Bâtiment et travaux publics', 'Transport et logistique',
    'Santé et éducation', 'Autre secteur'];
  const BANKS = ['Banque Atlas Démo', 'Banque du Souss Démo', 'Caisse du Rif Démo', 'Crédit Maghreb Démo'];
  const STATUTS = [['ae', 'Auto-entrepreneur'], ['pp', 'Personne physique (entreprise individuelle)'],
    ['sarl', 'SARL ou SARL AU immatriculée'], ['creation', 'Société en cours de création']];
  const FORMES = ['SARL', 'SARL AU', 'SA'];
  const DURATIONS = [12, 24, 36, 48, 60, 72, 84];

  const PROGRAMS = [
    { id: 'prog-a', title: 'Programme A : prêt bancaire pour jeunes entrepreneurs',
      blurb: 'Crédit de démarrage accordé par une banque partenaire, avec garantie publique. Montant maximum de la demande : 1 200 000 MAD.', max: 1200000 },
    { id: 'prog-b', title: 'Programme B : garantie de prêt express',
      blurb: 'Garantie sur un crédit pour lequel votre banque a déjà donné un accord de principe. Montant maximum de la demande : 2 000 000 MAD. Réponse annoncée sous 48 h.', max: 2000000 },
    { id: 'prog-c', title: 'Programme C : subvention à l\'investissement', blurb: 'Bientôt disponible dans ce portail de démonstration.', disabled: true },
    { id: 'prog-d', title: 'Programme D : prêt d\'honneur', blurb: 'Bientôt disponible dans ce portail de démonstration.', disabled: true },
  ];

  const DOCS = {
    cin: 'Copie de la carte nationale (recto-verso)', cv: 'Curriculum vitae du porteur de projet', plan: 'Plan d\'affaires',
    financement: 'Plan de financement', previsions: 'Prévisions financières sur 5 ans', faisabilite: 'Étude de faisabilité',
    devis: 'Devis ou factures pro forma des investissements', bail: 'Contrat de bail ou titre de propriété du local',
    rc: 'Extrait du registre de commerce', accord: 'Lettre d\'accord de principe de la banque',
  };
  const SLOTS = {
    'prog-a': [['cin', true], ['cv', true], ['plan', true], ['financement', true], ['previsions', true], ['faisabilite', false], ['devis', false], ['bail', false]],
    'prog-b': [['cin', true], ['cv', true], ['plan', true], ['financement', true], ['previsions', true], ['rc', 'sarl'], ['accord', true], ['faisabilite', false], ['devis', false]],
  };

  // ---------------------------------------------------------------- helpers
  const onlyDigits = (s) => /^\d+$/.test(s);
  function parseDate(s) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || '');
    if (!m) return null;
    const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    return d.getUTCFullYear() === +m[3] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[1] ? d : null;
  }
  function addMonths(d, n) { const x = new Date(d.getTime()); x.setUTCMonth(x.getUTCMonth() + n); return x; }
  function ageOn(birth, today) {
    let a = today.getUTCFullYear() - birth.getUTCFullYear();
    const before = today.getUTCMonth() < birth.getUTCMonth() || (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate());
    return before ? a - 1 : a;
  }
  const DATE_MSG = 'Format de date invalide : saisissez JJ/MM/AAAA (par exemple 05/03/2027).';
  const AMOUNT_MSG = 'Saisissez le montant en chiffres uniquement, sans espace, sans virgule ni devise (par exemple 250000).';
  const intIn = (lo, hi, what) => (s) => (onlyDigits(s) && +s >= lo && +s <= hi) || `${what} : un nombre entier entre ${lo} et ${hi}.`;
  const amount = (s) => (onlyDigits(s) && s.length <= 9 && +s > 0) || AMOUNT_MSG;

  // ---------------------------------------------------------------- fields
  // step: 1..3 ; type: text|textarea|select|radio ; label: alternatives (the variant picks one)
  // show(d, ctx) says whether the field exists ; v(value, d, ctx) returns true or an error message
  const FIELDS = {
    nom: { step: 1, type: 'text', label: ['Nom', 'Nom de famille', 'Nom patronymique'], autocomplete: 'family-name',
      v: (s) => /^[\p{L}][\p{L}' -]{1,39}$/u.test(s) || 'Nom invalide : lettres uniquement, 2 à 40 caractères.' },
    prenom: { step: 1, type: 'text', label: ['Prénom', 'Prénom usuel', 'Prénom(s)'], autocomplete: 'given-name',
      v: (s) => /^[\p{L}][\p{L}' -]{1,39}$/u.test(s) || 'Prénom invalide : lettres uniquement, 2 à 40 caractères.' },
    cin: { step: 1, type: 'text', label: ['Numéro de CIN', 'N° de la carte nationale', 'CIN'], hint: 'Majuscules et chiffres, sans espace (par exemple AB123456).',
      v: (s) => /^[A-Z]{1,2}\d{5,6}$/.test(s) || 'Numéro de CIN invalide : 1 ou 2 lettres majuscules puis 5 ou 6 chiffres, sans espace.' },
    date_naissance: { step: 1, type: 'text', label: ['Date de naissance', 'Né(e) le', 'Date de naissance du porteur'], hint: 'Format JJ/MM/AAAA.',
      v: (s, d, c) => { const x = parseDate(s); if (!x) return DATE_MSG; const a = ageOn(x, c.today); return (a >= 18 && a <= 65) || 'Le porteur doit avoir entre 18 et 65 ans.'; } },
    sexe: { step: 1, type: 'radio', label: ['Sexe', 'Genre', 'Sexe du porteur'], options: [['F', 'Femme'], ['M', 'Homme']], v: (s) => !!s || 'Choisissez une option.' },
    adresse: { step: 1, type: 'textarea', rows: 2, label: ['Adresse personnelle', 'Adresse de résidence', 'Adresse du porteur'],
      v: (s) => (s.length >= 10 && s.length <= 200) || 'Adresse trop courte ou trop longue (10 à 200 caractères).' },
    ville_residence: { step: 1, type: 'select', label: ['Ville de résidence', 'Ville', 'Ville de domiciliation'], options: CITIES.map((c) => [c, c]), v: (s) => !!s || 'Choisissez une ville.' },
    ville_residence_autre: { step: 1, type: 'text', label: ['Précisez la ville de résidence'], show: (d) => d.ville_residence === 'Autre', v: (s) => s.length >= 2 || 'Précisez la ville.' },
    telephone: { step: 1, type: 'text', label: ['Téléphone mobile', 'Numéro de téléphone', 'GSM'], autocomplete: 'tel', hint: '10 chiffres sans espace ni tiret (par exemple 0612345678).',
      v: (s) => /^0[5-7]\d{8}$/.test(s) || 'Numéro invalide : 10 chiffres commençant par 05, 06 ou 07, sans espace ni tiret.' },
    email: { step: 1, type: 'text', label: ['Adresse e-mail', 'Courriel', 'E-mail de contact'], autocomplete: 'email',
      v: (s) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(s) || 'Adresse e-mail invalide.' },

    statut: { step: 2, type: 'select', first: true, label: ['Statut juridique', 'Forme juridique', 'Statut de l\'entreprise'], options: STATUTS, v: (s) => !!s || 'Choisissez un statut.' },
    numero_ae: { step: 2, type: 'text', label: ['Numéro de carte d\'auto-entrepreneur', 'N° auto-entrepreneur'], show: (d) => d.statut === 'ae',
      v: (s) => /^\d{8,10}$/.test(s) || 'Numéro invalide : 8 à 10 chiffres.' },
    raison_sociale: { step: 2, type: 'text', label: ['Raison sociale', 'Dénomination sociale', 'Nom de la société'], show: (d) => d.statut === 'sarl',
      v: (s) => s.length >= 3 || 'Raison sociale trop courte.' },
    rc: { step: 2, type: 'text', label: ['Numéro du registre de commerce', 'N° RC'], show: (d) => d.statut === 'sarl', hint: 'Chiffres uniquement.',
      v: (s) => /^\d{1,9}$/.test(s) || 'Numéro de RC invalide : chiffres uniquement.' },
    tribunal_rc: { step: 2, type: 'select', label: ['Tribunal d\'immatriculation', 'Ville du registre de commerce'], show: (d) => d.statut === 'sarl', options: CITIES.filter((c) => c !== 'Autre').map((c) => [c, c]),
      v: (s) => !!s || 'Choisissez un tribunal.' },
    ice: { step: 2, type: 'text', label: ['ICE (identifiant commun de l\'entreprise)', 'Numéro ICE'], show: (d) => d.statut === 'sarl' || d.statut === 'pp', hint: '15 chiffres.',
      v: (s) => /^\d{15}$/.test(s) || 'ICE invalide : exactement 15 chiffres.' },
    date_creation: { step: 2, type: 'text', label: ['Date de création de la société', 'Date d\'immatriculation'], show: (d) => d.statut === 'sarl', hint: 'Format JJ/MM/AAAA.',
      v: (s, d, c) => { const x = parseDate(s); if (!x) return DATE_MSG; return x <= c.today || 'La date de création ne peut pas être dans le futur.'; } },
    raison_sociale_prevue: { step: 2, type: 'text', label: ['Dénomination envisagée', 'Nom prévu de la société'], show: (d) => d.statut === 'creation',
      v: (s) => s.length >= 3 || 'Dénomination trop courte.' },
    forme_prevue: { step: 2, type: 'select', label: ['Forme juridique envisagée', 'Forme prévue'], show: (d) => d.statut === 'creation', options: FORMES.map((c) => [c, c]), v: (s) => !!s || 'Choisissez une forme.' },
    secteur: { step: 2, type: 'select', label: ['Secteur d\'activité', 'Domaine d\'activité', 'Secteur'], options: SECTORS.map((c) => [c, c]), v: (s) => !!s || 'Choisissez un secteur.' },
    effectif: { step: 2, type: 'text', label: ['Effectif actuel', 'Nombre de salariés actuellement', 'Employés à ce jour'], hint: 'Nombre entier, 0 si aucun.', v: intIn(0, 250, 'Effectif') },
    ca: { step: 2, type: 'text', label: ['Chiffre d\'affaires du dernier exercice (MAD)', 'CA annuel N-1 (MAD)'], show: (d) => d.statut !== 'creation', hint: 'En dirhams, chiffres uniquement ; 0 si aucune activité.',
      v: (s) => (onlyDigits(s) && s.length <= 10) || AMOUNT_MSG },
    patente: { step: 2, type: 'text', label: ['Numéro de patente (facultatif)'], optional: true, extra: true, v: (s) => !s || /^\d{5,10}$/.test(s) || 'Numéro de patente invalide.' },

    intitule: { step: 3, type: 'text', label: ['Intitulé du projet', 'Titre du projet', 'Nom du projet'], v: (s) => (s.length >= 5 && s.length <= 120) || 'Intitulé : 5 à 120 caractères.' },
    description: { step: 3, type: 'textarea', rows: 6, max: 1500, label: ['Description du projet', 'Présentation succincte du projet', 'Résumé du projet'], hint: 'Entre 80 et 1500 caractères.',
      v: (s) => (s.length >= 80 && s.length <= 1500) || 'Description : entre 80 et 1500 caractères.' },
    investissement: { step: 3, type: 'text', label: ['Coût total de l\'investissement (MAD)', 'Montant total du projet (MAD)', 'Investissement total (MAD)'], hint: 'Chiffres uniquement.', v: amount },
    montant: { step: 3, type: 'text', label: ['Montant du financement demandé (MAD)', 'Montant du crédit sollicité (MAD)', 'Financement sollicité (MAD)'], hint: 'Chiffres uniquement.',
      v: (s, d, c) => { const r = amount(s); if (r !== true) return r; return +s <= c.program.max || `Le montant dépasse le plafond du programme (${c.program.max} MAD).`; } },
    apport: { step: 3, type: 'text', label: ['Apport personnel (MAD)', 'Fonds propres (MAD)', 'Autofinancement (MAD)'], hint: 'Chiffres uniquement ; 0 si aucun.',
      v: (s) => (onlyDigits(s) && s.length <= 9) || AMOUNT_MSG },
    duree: { step: 3, type: 'select', label: ['Durée du financement', 'Durée de remboursement souhaitée', 'Durée du crédit'], options: DURATIONS.map((n) => [String(n), `${n} mois`]), v: (s) => !!s || 'Choisissez une durée.' },
    emplois: { step: 3, type: 'text', label: ['Emplois à créer', 'Nombre d\'emplois à créer', 'Créations d\'emplois prévues'], hint: 'Nombre entier, 0 si aucun.', v: intIn(0, 50, 'Emplois') },
    demarrage: { step: 3, type: 'text', label: ['Date de démarrage prévue', 'Début d\'activité envisagé', 'Date de lancement'], hint: 'Format JJ/MM/AAAA, dans les 24 mois à venir.',
      v: (s, d, c) => { const x = parseDate(s); if (!x) return DATE_MSG; if (x < c.today) return 'La date de démarrage doit être dans le futur.'; return x <= addMonths(c.today, 24) || 'La date de démarrage doit être dans les 24 mois à venir.'; } },
    ville_projet: { step: 3, type: 'select', label: ['Ville du projet', 'Lieu de réalisation', 'Localisation du projet'], options: CITIES.filter((c) => c !== 'Autre').map((c) => [c, c]), v: (s) => !!s || 'Choisissez une ville.' },
    banque: { step: 3, type: 'select', label: ['Banque partenaire choisie', 'Banque'], show: (d, c) => c.program.id === 'prog-a', options: BANKS.map((c) => [c, c]), v: (s) => !!s || 'Choisissez une banque.' },
    banque_accord: { step: 3, type: 'select', label: ['Banque ayant donné son accord de principe', 'Banque prêteuse'], show: (d, c) => c.program.id === 'prog-b', options: BANKS.map((c) => [c, c]), v: (s) => !!s || 'Choisissez une banque.' },
  };
  const ORDER = Object.keys(FIELDS);

  // step 4 (declarations) is handled by the UI: attestation, conditions, robot
  const STEP_TITLES = { 1: 'Identité du porteur', 2: 'Entreprise', 3: 'Projet et financement', 4: 'Déclarations' };

  function visible(id, d, c) { const f = FIELDS[id]; return !f.show || !!f.show(d, c); }
  function stepFields(step, d, c) { return ORDER.filter((id) => FIELDS[id].step === step && visible(id, d, c)); }

  // returns {fieldId: message}
  function validateStep(step, d, c) {
    const errors = {};
    for (const id of stepFields(step, d, c)) {
      const f = FIELDS[id], val = (d[id] == null ? '' : String(d[id])).trim();
      if (!val && !f.optional) { errors[id] = f.type === 'select' || f.type === 'radio' ? 'Choisissez une option.' : 'Ce champ est obligatoire.'; continue; }
      const r = f.v(val, d, c);
      if (r !== true) errors[id] = r;
    }
    if (step === 3 && !errors.investissement && !errors.montant && !errors.apport) {
      const inv = +d.investissement, dem = +d.montant, app = +d.apport;
      if (dem > inv) errors.montant = 'Le financement demandé ne peut pas dépasser le coût total de l\'investissement.';
      else if (app + dem !== inv) errors.apport = `Le plan de financement doit être équilibré : apport personnel + financement demandé = coût total (${inv} MAD).`;
    }
    return errors;
  }

  function slotsFor(programId, d) {
    return (SLOTS[programId] || []).map(([id, req]) => ({ id, label: DOCS[id], required: req === true || (req === 'sarl' && d.statut === 'sarl') }));
  }

  // ---------------------------------------------------------------- seeded variants (variant 0 = canonical)
  function hash32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function labelFor(id, variant) { const L = FIELDS[id].label; return variant ? L[hash32(id + ':' + variant) % L.length] : L[0]; }
  function orderFor(ids, step, variant) {
    if (!variant) return ids.slice();
    const rnd = mulberry(hash32('order:' + step + ':' + variant));
    const firsts = ids.filter((i) => FIELDS[i].first), rest = ids.filter((i) => !FIELDS[i].first);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    // a dependent field must stay after the field that controls it (statut, ville)
    const out = firsts.concat(rest);
    const pull = (dep, ctl) => { const a = out.indexOf(dep), b = out.indexOf(ctl); if (a > -1 && b > -1 && a < b) { out.splice(a, 1); out.splice(out.indexOf(ctl) + 1, 0, dep); } };
    pull('ville_residence_autre', 'ville_residence');
    return out;
  }
  function inputId(id, variant) { return 'f-' + id + (variant ? '-' + (hash32('id' + id + variant) % 4096).toString(36) : ''); }
  function showExtra(variant) { return variant % 2 === 1; }

  const api = { CITIES, SECTORS, BANKS, STATUTS, PROGRAMS, DOCS, SLOTS, FIELDS, ORDER, STEP_TITLES, visible, stepFields, validateStep, slotsFor,
    parseDate, labelFor, orderFor, inputId, showExtra, hash32, ageOn, addMonths };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GD = api;
})(typeof window !== 'undefined' ? window : globalThis);
