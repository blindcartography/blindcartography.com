/*
  Blind Cartography: the register of Echo Bloom.

  Reads the register's published Public tab (a CSV) when the page opens and
  fills in the counts, the classification, the newest entries, the issued
  records, and the entry at the address the visitor followed.

  Nothing private lives here: the Public tab already withholds private titles,
  and this script shows only what that tab contains.
*/
(function () {
  'use strict';

  // The register's Public tab, published to the web as CSV.
  // A data-register attribute on <html> overrides it (used for local testing).
  var REGISTER_CSV = document.documentElement.getAttribute('data-register') ||
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vQG5kSXcCXMFxZU2_6ystyzjkBRnCy16ctDKjIHql_2v8haJVUccxWNwMIOnUcXWbzZHV2IUq5xKlx7/pub?gid=648257099&single=true&output=csv';

  var MEDIA = {
    CO: ['Composition', 'Compositions'],
    SC: ['Score', 'Scores'],
    TX: ['Text', 'Texts'],
    SR: ['Sound recording', 'Sound recordings'],
    IM: ['Still image', 'Still images'],
    MV: ['Moving image', 'Moving images'],
    EV: ['Event', 'Events'],
    OB: ['Object', 'Objects'],
    CL: ['Collection', 'Collections'],
    IN: ['Interactive', 'Interactive']
  };
  var MEDIA_ORDER = ['CO', 'SC', 'TX', 'SR', 'IM', 'MV', 'EV', 'OB', 'CL', 'IN'];
  var CLASSES = ['Work', 'Study', 'Ephemera'];
  var CLASS_PLURAL = { Work: 'Works', Study: 'Studies', Ephemera: 'Ephemera' };
  var LATEST_COUNT = 6;

  var register = null; // { entries, byKey, byBC }

  /* ---------------- Reading the register ---------------- */

  function parseCSV(text) {
    var rows = [], row = [], field = '', i = 0, inQuotes = false, c;
    text = text.replace(/^﻿/, '');
    while (i < text.length) {
      c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"') { inQuotes = true; i++; continue; }
      if (c === ',') { row.push(field); field = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += c; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function buildRegister(rows) {
    if (!rows.length) { throw new Error('The register is empty.'); }
    var header = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    function col() {
      for (var a = 0; a < arguments.length; a++) {
        var idx = header.indexOf(arguments[a]);
        if (idx !== -1) { return idx; }
      }
      return -1;
    }
    var C = {
      number: col('number', 'full number'),
      medium: col('medium'),
      cls: col('class'),
      status: col('status'),
      title: col('title'),
      made: col('date made'),
      released: col('released'),
      relations: col('relations'),
      period: col('period'),
      bc: col('bc number', 'bc'),
      link: col('link', 'issued'),
      entered: col('entered', 'date registered', 'registered')
    };
    if (C.number === -1) { throw new Error('The register has no Number column.'); }

    var entries = [], byKey = {}, byBC = {};
    for (var r = 1; r < rows.length; r++) {
      var cells = rows[r];
      var get = function (k) { return C[k] === -1 ? '' : String(cells[C[k]] || '').trim(); };
      var parsed = parseNumber(get('number'));
      if (!parsed || parsed.kind !== 'B') { continue; }
      var status = get('status') || 'Private';
      var e = {
        number: get('number').toUpperCase(),
        year: parsed.year,
        seq: parsed.seq,
        medium: (get('medium') || parsed.medium || '').toUpperCase(),
        cls: get('cls'),
        status: status,
        isPublic: /^public$/i.test(status),
        title: get('title'),
        made: get('made'),
        released: get('released'),
        relations: get('relations'),
        period: get('period'),
        bc: get('bc').toUpperCase(),
        link: get('link'),
        entered: get('entered')
      };
      entries.push(e);
      byKey[e.year + '.' + e.seq] = e;
    }
    entries.sort(function (a, b) { return a.year - b.year || a.seq - b.seq; });

    // The release for each BC number: its collection if it has one, else its first public entry.
    entries.forEach(function (e) {
      if (!e.bc || !e.isPublic) { return; }
      var current = byBC[e.bc];
      if (!current || (e.medium === 'CL' && current.medium !== 'CL')) { byBC[e.bc] = e; }
    });
    return { entries: entries, byKey: byKey, byBC: byBC };
  }

  /* ---------------- Numbers ---------------- */

  // Accepts B.2026.0056-SR, b.2026.56, B2026.0056, B.2026.0043-MV/2, BC001, bc1.
  function parseNumber(raw) {
    if (!raw) { return null; }
    var s = String(raw).trim().replace(/^\/+|\/+$/g, '').replace(/\s+/g, '').toUpperCase();
    var m = s.match(/^B\.?(\d{4})\.(\d{1,4})(?:-([A-Z]{2}))?(?:\/(\d+))?$/);
    if (m) {
      return { kind: 'B', year: +m[1], seq: +m[2], medium: m[3] || '', part: m[4] || '' };
    }
    m = s.match(/^BC-?(\d{1,3})$/);
    if (m) { return { kind: 'BC', bc: 'BC' + ('00' + m[1]).slice(-3) }; }
    return null;
  }

  function pad4(n) { return ('000' + n).slice(-4); }

  function canonical(parsed) {
    if (parsed.kind === 'BC') { return parsed.bc; }
    var e = register && register.byKey[parsed.year + '.' + parsed.seq];
    var base = e ? e.number : 'B.' + parsed.year + '.' + pad4(parsed.seq) + (parsed.medium ? '-' + parsed.medium : '');
    return base + (parsed.part ? '/' + parsed.part : '');
  }

  function lookup(parsed) {
    if (!register || !parsed) { return null; }
    if (parsed.kind === 'BC') { return register.byBC[parsed.bc] || null; }
    return register.byKey[parsed.year + '.' + parsed.seq] || null;
  }

  function membersOf(release) {
    var tag = new RegExp('\\bin\\s+(?:' + release.year + '\\.)?' + pad4(release.seq) + '\\b', 'i');
    return register.entries.filter(function (e) { return tag.test(e.relations); });
  }

  /* ---------------- Building labels ---------------- */

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] === null || attrs[k] === undefined || attrs[k] === false) { return; }
        if (k === 'text') { node.textContent = attrs[k]; }
        else if (k === 'className') { node.className = attrs[k]; }
        else { node.setAttribute(k, attrs[k]); }
      });
    }
    (children || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) { return; }
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function entryLink(number, text, className) {
    return el('a', { href: '/' + number, 'data-entry': number, className: className || null, text: text || number });
  }

  function field(name, value) {
    if (value === '' || value === null || value === undefined) { return null; }
    return el('div', { className: 'field' }, [
      el('dt', { text: name }),
      el('dd', null, [
        el('span', { className: 'field__leader', 'aria-hidden': 'true' }),
        el('span', { className: 'field__value' }, [value])
      ])
    ]);
  }

  // Only ordinary web links from the register are followed.
  function safeUrl(url) { return /^https?:\/\//i.test(url || '') ? url : ''; }

  // "of 0008, in 0048" becomes links wherever a number resolves to an entry.
  function relationsNode(entry) {
    var text = entry.relations;
    if (!text) { return null; }
    var span = el('span');
    var re = /\b(?:(\d{4})\.)?(\d{4})\b/g, last = 0, m;
    while ((m = re.exec(text))) {
      var year = m[1] ? +m[1] : entry.year;
      var target = register.byKey[year + '.' + (+m[2])];
      if (!target) { continue; }
      span.appendChild(document.createTextNode(text.slice(last, m.index)));
      span.appendChild(entryLink(target.number, m[0]));
      last = m.index + m[0].length;
    }
    span.appendChild(document.createTextNode(text.slice(last)));
    return span;
  }

  function mediumName(code) { return MEDIA[code] ? MEDIA[code][0] : code; }

  function displayTitle(e) {
    if (e.isPublic) { return e.title || 'Untitled'; }
    if (/^sealed$/i.test(e.status)) { return 'Sealed'; }
    if (/^restricted$/i.test(e.status)) { return (e.title && !/^private$/i.test(e.title)) ? e.title : 'Issued to the list only'; }
    if (/^withdrawn$/i.test(e.status)) { return 'Withdrawn'; }
    return 'Held privately';
  }

  // A specimen label for one entry. size: 'large' | 'small'.
  function label(e, size) {
    var isPrivate = !e.isPublic;
    var classes = 'label' + (size === 'large' ? ' label--large' : '') + (isPrivate ? ' label--private' : '');
    var fields = el('dl', { className: 'label__fields' }, isPrivate ? [
      size === 'large' ? field('Status', e.status) : null,
      field('Entered', e.entered)
    ] : [
      size === 'large' ? field('Class', e.cls) : null,
      size === 'large' ? field('Medium', mediumName(e.medium)) : null,
      field('Period', size === 'large' ? e.period : ''),
      field('Made', e.made),
      field('Issued', e.released),
      e.relations ? field('Relations', relationsNode(e)) : null,
      field('BC number', size === 'large' ? e.bc : ''),
      field('Entered', e.entered)
    ]);
    var head = size === 'large'
      ? [el('span', { text: 'Blind Cartography' }), el('span', { text: 'Register' })]
      : [el('span', { text: e.cls || '' }), el('span', { text: mediumName(e.medium) })];
    var titleTag = size === 'large' ? 'h2' : 'span';
    return el('article', { className: classes, 'aria-label': 'Entry ' + e.number + (isPrivate ? ', held privately' : ', ' + (e.title || '')) }, [
      el('div', { className: 'label__head' }, head),
      size === 'large' ? el('span', { className: 'label__number', text: e.number }) : entryLink(e.number, e.number, 'label__number'),
      el(titleTag, { className: 'label__title', text: displayTitle(e) }),
      fields.childNodes.length ? fields : null
    ]);
  }

  // "Replica, single recording" is shown as "Replica" on its type label.
  function releaseName(release) {
    return (release.title || '').replace(/,\s*(single|album|live)\s+recording$/i, '') || release.title;
  }

  function typeLabel(release, size) {
    var members = membersOf(release);
    var form = release.medium === 'CL' ? 'Album' : (release.medium === 'SR' ? 'Single' : mediumName(release.medium));
    var line = form + (members.length ? ' · ' + members.length + (members.length === 1 ? ' recording' : ' recordings') : '');
    var node = el('article', { className: 'label label--type' + (size === 'large' ? ' label--large' : ''), 'aria-label': release.bc + ', ' + releaseName(release) }, [
      el('div', { className: 'label__head' }, [el('span', { text: 'Type' }), el('span', { text: release.bc })]),
      el(size === 'large' ? 'h2' : 'span', { className: 'label__title', text: releaseName(release) }),
      el('span', { className: 'issued__line', text: line }),
      release.released ? el('span', { className: 'issued__line muted', text: 'Issued ' + release.released }) : null,
      entryLink(release.number, release.number, 'issued__number'),
      safeUrl(release.link)
        ? el('a', { className: 'issued__listen', href: safeUrl(release.link), text: 'Listen →' })
        : el('a', { className: 'issued__listen', href: 'https://www.echobloom.com', text: 'Listen →' })
    ]);
    return node;
  }

  /* ---------------- Sections ---------------- */

  function renderCounts() {
    var total = register.entries.length;
    var open = register.entries.filter(function (e) { return e.isPublic; }).length;
    var newest = register.entries[register.entries.length - 1];
    var parts = [total + ' entries', open + ' open', (total - open) + ' private'];
    if (newest) { parts.push('newest ' + newest.number); }
    document.getElementById('counts').textContent = parts.join(' · ');
  }

  function renderClassification() {
    var body = document.getElementById('classification-body');
    var foot = document.getElementById('classification-foot');
    body.textContent = ''; foot.textContent = '';
    var totals = { Work: 0, Study: 0, Ephemera: 0, all: 0 };
    MEDIA_ORDER.forEach(function (code) {
      var rowTotal = 0;
      var cells = CLASSES.map(function (cls) {
        var n = register.entries.filter(function (e) { return e.medium === code && e.cls === cls; }).length;
        rowTotal += n; totals[cls] += n;
        if (!n) { return el('td', { className: 'num empty', text: '·' }); }
        var button = el('button', {
          type: 'button', className: 'count-button', 'aria-expanded': 'false', 'aria-controls': 'listing',
          'data-medium': code, 'data-class': cls,
          'aria-label': n + ' ' + MEDIA[code][1].toLowerCase() + ', ' + CLASS_PLURAL[cls].toLowerCase(),
          text: String(n)
        });
        return el('td', { className: 'num' }, [button]);
      });
      totals.all += rowTotal;
      body.appendChild(el('tr', null, [
        el('th', { scope: 'row', text: MEDIA[code][1] }),
        el('td', { text: code })
      ].concat(cells, [el('td', { className: 'num' + (rowTotal ? '' : ' empty'), text: String(rowTotal) })])));
    });
    foot.appendChild(el('tr', null, [
      el('th', { scope: 'row', text: 'Total' }),
      el('td'),
      el('td', { className: 'num', text: String(totals.Work) }),
      el('td', { className: 'num', text: String(totals.Study) }),
      el('td', { className: 'num', text: String(totals.Ephemera) }),
      el('td', { className: 'num', text: String(totals.all) })
    ]));
  }

  function showListing(code, cls, button) {
    var listing = document.getElementById('listing');
    var buttons = document.querySelectorAll('.count-button');
    var wasOpen = button.getAttribute('aria-expanded') === 'true';
    Array.prototype.forEach.call(buttons, function (b) { b.setAttribute('aria-expanded', 'false'); });
    listing.textContent = '';
    if (wasOpen) { listing.hidden = true; return; }
    button.setAttribute('aria-expanded', 'true');
    var items = register.entries.filter(function (e) { return e.medium === code && e.cls === cls; });
    var close = el('button', { type: 'button', className: 'arrival__close', text: 'Close' });
    close.addEventListener('click', function () {
      listing.hidden = true; listing.textContent = '';
      button.setAttribute('aria-expanded', 'false'); button.focus();
    });
    listing.appendChild(el('div', { className: 'listing__head' }, [
      el('h3', { className: 'listing__title', text: MEDIA[code][1] + ' · ' + CLASS_PLURAL[cls] + ' · ' + items.length + (items.length === 1 ? ' entry' : ' entries') }),
      close
    ]));
    listing.appendChild(el('div', { className: 'tray tray--wide' }, items.map(function (e) { return label(e, 'small'); })));
    listing.hidden = false;
  }

  function renderLatest() {
    var tray = document.getElementById('latest-tray');
    var newest = register.entries.slice(-LATEST_COUNT).reverse();
    if (!newest.some(function (e) { return e.isPublic; })) {
      var publics = register.entries.filter(function (e) { return e.isPublic; });
      if (publics.length) { newest[newest.length - 1] = publics[publics.length - 1]; }
    }
    tray.textContent = '';
    newest.forEach(function (e) { tray.appendChild(label(e, 'small')); });
  }

  function renderIssued() {
    var list = document.getElementById('issued-list');
    var codes = Object.keys(register.byBC).sort();
    list.textContent = '';
    if (!codes.length) { list.appendChild(el('p', { className: 'status', text: 'Nothing has been issued yet.' })); return; }
    codes.forEach(function (bc) { list.appendChild(typeLabel(register.byBC[bc], 'small')); });
  }

  /* ---------------- The entry the visitor followed ---------------- */

  function renderArrival(raw, how) {
    var section = document.getElementById('arrival');
    section.textContent = '';
    if (!raw) { section.hidden = true; return; }
    var parsed = parseNumber(raw);
    var lead = how === 'lookup' ? 'You looked up ' : 'You followed ';

    if (!parsed) {
      section.appendChild(el('p', { className: 'arrival__lead', text: 'No page at this address.' }));
    } else if (!register) {
      section.appendChild(el('p', { className: 'arrival__lead', text: lead + canonical(parsed) + '. Reading the register…' }));
    } else {
      var entry = lookup(parsed);
      var shown = canonical(parsed);
      section.appendChild(el('p', { className: 'arrival__lead', text: lead + shown + '.' }));
      if (!entry) {
        section.appendChild(el('div', { className: 'arrival__side' }, [
          el('p', { text: parsed.kind === 'BC'
            ? 'No record has been issued as ' + parsed.bc + ' yet.'
            : 'There is no entry ' + shown + ' in the register. Numbers are given in order, so it may not have been reached yet.' })
        ]));
      } else {
        var side = [];
        if (parsed.kind === 'BC') {
          var members = membersOf(entry);
          side.push(el('p', { text: releaseName(entry) + ' was issued as ' + entry.bc + '. Its Bloom number is ' + entry.number + '.' }));
          if (members.length) {
            var list = el('p', { className: 'muted' }, ['Contents: ']);
            members.forEach(function (m, i) {
              if (i) { list.appendChild(document.createTextNode(', ')); }
              list.appendChild(entryLink(m.number, pad4(m.seq)));
            });
            list.appendChild(document.createTextNode('.'));
            side.push(list);
          }
          side.push(el('a', { className: 'button', href: safeUrl(entry.link) || 'https://www.echobloom.com', text: safeUrl(entry.link) ? 'Listen' : 'Hear it at echobloom.com' }));
        } else if (!entry.isPublic) {
          side.push(el('p', { text: 'This entry is held privately. Its number, class and medium are public; its title and contents are not.' }));
        } else {
          if (safeUrl(entry.link)) { side.push(el('a', { className: 'button', href: safeUrl(entry.link), text: 'Hear or see it' })); }
          side.push(el('p', { className: 'muted' }, ['The work itself is heard and seen at ', el('a', { href: 'https://www.echobloom.com', text: 'echobloom.com' }), '. Each entry will have a page of its own when the full register opens.']));
        }
        var close = el('button', { type: 'button', className: 'arrival__close', text: 'Close' });
        close.addEventListener('click', function () { navigate(null); });
        side.push(close);
        section.appendChild(el('div', { className: 'arrival__body' }, [
          parsed.kind === 'BC' ? typeLabel(entry, 'large') : label(entry, 'large'),
          el('div', { className: 'arrival__side' }, side)
        ]));
        document.title = (entry.isPublic ? entry.title + ' · ' : '') + entry.number + ' · Blind Cartography';
      }
    }
    section.hidden = false;
  }

  /* ---------------- Addresses ---------------- */

  function currentRequest() {
    var params = new URLSearchParams(location.search);
    var n = params.get('n');
    if (n) {
      var parsed = parseNumber(n);
      // Arriving from 404.html: show the number's own address again.
      if (parsed && history.replaceState) { history.replaceState(null, '', '/' + n.replace(/^\/+/, '')); }
      return n;
    }
    var path = location.pathname.replace(/^\/+|\/+$/g, '');
    if (!path || path === 'index.html') { return null; }
    try { path = decodeURIComponent(path); } catch (err) { /* leave as is */ }
    return path;
  }

  function navigate(number, how) {
    var target = number ? '/' + number : '/';
    if (history.pushState && location.pathname !== target) { history.pushState(null, '', target); }
    document.title = 'Blind Cartography';
    renderArrival(number, how);
    if (number) {
      var section = document.getElementById('arrival');
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---------------- Wiring ---------------- */

  function onReady() {
    var form = document.getElementById('find');
    var input = document.getElementById('find-input');
    var message = document.getElementById('find-message');

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var parsed = parseNumber(input.value);
      if (!parsed) {
        message.textContent = 'That isn’t a register number. Numbers look like B.2026.0001 or BC001.';
        return;
      }
      message.textContent = '';
      navigate(canonical(parsed), 'lookup');
    });

    document.addEventListener('click', function (event) {
      var link = event.target.closest && event.target.closest('a[data-entry]');
      if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
        event.preventDefault();
        navigate(link.getAttribute('data-entry'));
        return;
      }
      var count = event.target.closest && event.target.closest('.count-button');
      if (count) { showListing(count.getAttribute('data-medium'), count.getAttribute('data-class'), count); }
    });

    window.addEventListener('popstate', function () { renderArrival(currentRequest()); });

    var request = currentRequest();
    if (request) { renderArrival(request); }

    fetch(REGISTER_CSV)
      .then(function (response) {
        if (!response.ok) { throw new Error('The register answered ' + response.status + '.'); }
        return response.text();
      })
      .then(function (text) {
        register = buildRegister(parseCSV(text));
        renderCounts();
        renderClassification();
        renderLatest();
        renderIssued();
        if (request) { renderArrival(request); }
      })
      .catch(function () {
        var note = 'The register could not be read just now. Please try again in a moment.';
        document.getElementById('counts').textContent = note;
        document.getElementById('latest-tray').textContent = note;
        document.getElementById('issued-list').textContent = note;
        if (request) {
          var section = document.getElementById('arrival');
          section.textContent = '';
          section.appendChild(el('p', { className: 'arrival__lead', text: note }));
          section.hidden = false;
        }
      });
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', onReady); }
  else { onReady(); }
})();
