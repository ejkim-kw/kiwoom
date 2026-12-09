/* Virtual keys for the desktop handset preview. */
(() => {
  'use strict';

  const desktop = matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)');
  const device = document.querySelector('.phone-device');
  const display = device.querySelector('.device-display');
  const panel = document.createElement('section');
  panel.className = 'preview-keypad';
  panel.setAttribute('role', 'group');

  const digits = Array.from('1234567890');
  const korean = ['ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ', 'ㅋㅌㅊㅍㅠㅜㅡ'];
  const latin = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const symbols = ['1234567890', '@._-/!?:+', ',()#%&='];
  const shifted = {'ㅂ':'ㅃ','ㅈ':'ㅉ','ㄷ':'ㄸ','ㄱ':'ㄲ','ㅅ':'ㅆ','ㅐ':'ㅒ','ㅔ':'ㅖ'};
  const initials = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const vowels = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
  const finals = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
  const vowelPairs = {'ㅘ':'ㅗㅏ','ㅙ':'ㅗㅐ','ㅚ':'ㅗㅣ','ㅝ':'ㅜㅓ','ㅞ':'ㅜㅔ','ㅟ':'ㅜㅣ','ㅢ':'ㅡㅣ'};
  const finalPairs = {'ㄳ':'ㄱㅅ','ㄵ':'ㄴㅈ','ㄶ':'ㄴㅎ','ㄺ':'ㄹㄱ','ㄻ':'ㄹㅁ','ㄼ':'ㄹㅂ','ㄽ':'ㄹㅅ','ㄾ':'ㄹㅌ','ㄿ':'ㄹㅍ','ㅀ':'ㄹㅎ','ㅄ':'ㅂㅅ'};
  const textInputs = 'textarea, input:not([type]), input:is([type="text"], [type="search"], [type="tel"], [type="email"], [type="url"], [type="password"])';
  let field = null;
  let mode, language, uppercase, layout, pending;
  let restoringFocus = false;
  let pointerDown = false;

  function syllable(initial, vowel, final = '') {
    return String.fromCharCode(0xac00 + (initials.indexOf(initial) * 21 + vowels.indexOf(vowel)) * 28 + finals.indexOf(final));
  }

  function syllableParts(char) {
    const code = char.charCodeAt(0) - 0xac00;
    if (code < 0 || code > 11171) return null;
    return [initials[Math.floor(code / 588)], vowels[Math.floor(code / 28) % 21], finals[code % 28]];
  }

  function composeKorean(previous, key) {
    const vowelKey = vowels.includes(key);
    if (vowelKey && initials.includes(previous)) return syllable(previous, key);
    const parts = syllableParts(previous);
    if (!parts) return null;
    const [initial, vowel, final] = parts;
    if (vowelKey && final) {
      const [left, next] = finalPairs[final] || ['', final];
      return syllable(initial, vowel, left) + syllable(next, key);
    }
    const pairs = vowelKey ? vowelPairs : finalPairs;
    const combined = Object.keys(pairs).find(char => pairs[char] === (vowelKey ? vowel : final) + key);
    if (vowelKey) return combined ? syllable(initial, combined) : null;
    if (combined) return syllable(initial, vowel, combined);
    return !final && finals.includes(key) ? syllable(initial, vowel, key) : null;
  }

  function deleteKorean(previous) {
    const parts = syllableParts(previous);
    if (!parts) return '';
    const [initial, vowel, final] = parts;
    if (final) return syllable(initial, vowel, finalPairs[final]?.[0]);
    return vowelPairs[vowel] ? syllable(initial, vowelPairs[vowel][0]) : initial;
  }

  function visible(control) {
    return control?.isConnected && !control.matches(':disabled') && !control.closest('[hidden], [inert], dialog:not([open])');
  }

  function eligible(control) {
    return desktop.matches && control?.matches(textInputs) && device.contains(control) &&
      visible(control) && (!control.readOnly || control.hasAttribute('data-preview-pin'));
  }

  function commitKorean(control = field) {
    if (!pending) return;
    pending = null;
    if (control?.isConnected) control.dispatchEvent(new CompositionEvent('compositionend', {bubbles:true}));
  }

  function shuffleDigits() {
    const shuffled = digits.slice();
    const random = crypto.getRandomValues(new Uint32Array(shuffled.length - 1));
    for (let i = shuffled.length - 1; i > 0; i--) {
      const choice = random[i - 1] % (i + 1);
      [shuffled[i], shuffled[choice]] = [shuffled[choice], shuffled[i]];
    }
    return shuffled;
  }

  function makeKey(action, text, label = text, style = '') {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = 'preview-keypad-key ' + style;
    key.dataset.keyAction = action;
    key.textContent = text;
    key.setAttribute('aria-label', label);
    return key;
  }

  const insert = text => makeKey('insert', text);
  const remove = () => makeKey('delete', '⌫', '한 글자 지우기', 'utility');

  function paint() {
    const focusedKey = panel.contains(document.activeElement) ? document.activeElement.dataset.keyAction : null;
    const header = document.createElement('div');
    header.className = 'preview-keypad-header';
    const title = document.createElement('strong');
    title.textContent = mode === 'secure' ? '계좌 비밀번호 보안키패드' :
      mode === 'numeric' ? '숫자 키패드' : '휴대폰 키패드';
    panel.setAttribute('aria-label', title.textContent);
    panel.toggleAttribute('data-secure', mode === 'secure');
    const doneLabel = field.enterKeyHint === 'search' ? '검색' : '완료';
    const done = makeKey('done', doneLabel);
    done.className = '';
    header.append(title, done);
    panel.replaceChildren(header);

    let rows;
    if (mode === 'numeric' || mode === 'secure') {
      const decimal = field.inputMode === 'decimal';
      const spacer = document.createElement('span');
      spacer.className = 'preview-keypad-spacer';
      rows = [layout.slice(0,3).map(insert), layout.slice(3,6).map(insert), layout.slice(6,9).map(insert),
        [decimal ? insert('.') : spacer, insert(layout[9]), remove()]];
    } else {
      const isSymbols = mode === 'symbols';
      const keys = isSymbols ? symbols : language === 'ko' ? korean : latin;
      const shift = makeKey('shift', '⇧', '대문자·쌍자음 전환', 'utility');
      shift.setAttribute('aria-pressed', String(uppercase));
      rows = keys.map(row => Array.from(row, char => insert(uppercase && !isSymbols ? shifted[char] || char.toUpperCase() : char)));
      if (!isSymbols) rows[2].unshift(shift);
      rows[2].push(remove());
      rows.push([
        makeKey('layout', isSymbols ? (language === 'ko' ? '한글' : 'ABC') : '123', '문자·기호 전환', 'utility'),
        makeKey('language', '한/영', '한글·영문 전환', 'utility'),
        makeKey('space', '스페이스', '공백', 'space'),
        insert('.')
      ]);
    }
    for (const keys of rows) {
      const row = document.createElement('div');
      row.className = 'preview-keypad-row';
      row.append(...keys);
      panel.append(row);
    }
    if (focusedKey) (panel.querySelector('[data-key-action="' + focusedKey + '"]') || panel.querySelector('button')).focus({preventScroll:true});
  }

  function reveal(control) {
    if (control !== field || !visible(control)) return;
    if (control.closest('#phone-form, #account-form') && window.ARSViewport) {
      window.ARSViewport.revealAuthField(control);
      return;
    }
    const scroller = control.closest('.sheet-body, #df-main, #service-viewport');
    const bounds = scroller?.getBoundingClientRect();
    if (!bounds) return;
    const header = scroller.querySelector('.topbar');
    const visibleTop = Math.max(bounds.top, header?.getBoundingClientRect().bottom ?? 0) + 8;
    const visibleBottom = bounds.bottom - 8;
    const row = (control.closest('.field') || control).getBoundingClientRect();
    const delta = row.top < visibleTop ? row.top - visibleTop : Math.max(0, row.bottom - visibleBottom);
    const scale = bounds.height / scroller.offsetHeight || 1;
    if (delta) scroller.scrollBy({top:delta / scale, behavior:'instant'});
  }

  function close(returnFocus = false) {
    if (!field) return;
    const control = field;
    field = null;
    commitKorean(control);
    panel.remove();
    display.classList.remove('preview-keypad-open');
    if (returnFocus && visible(control)) {
      restoringFocus = true;
      control.focus({preventScroll:true});
      restoringFocus = false;
      window.ARSViewport?.revealAuthField(control);
    }
  }

  function open(control) {
    if (control === field || restoringFocus) return;
    close();
    field = control;
    const secure = control.id === 'account-pin';
    const numeric = ['numeric','decimal','tel'].includes(control.inputMode) || control.type === 'tel';
    if (secure) {
      field.readOnly = true;
      field.setAttribute('data-preview-pin', '');
    }
    mode = secure ? 'secure' : numeric ? 'numeric' : 'text';
    language = ['email','url','password'].includes(control.type) || control.name === 'englishName' ? 'en' : 'ko';
    uppercase = false;
    layout = secure ? shuffleDigits() : digits;
    paint();
    const dialog = control.closest('dialog');
    if (dialog) dialog.append(panel);
    else display.insertBefore(panel, display.querySelector('.device-home-indicator'));
    display.classList.add('preview-keypad-open');
    requestAnimationFrame(() => reveal(control));
  }

  function edit(action, key) {
    const control = field;
    const value = control.value;
    let start = control.selectionStart ?? value.length;
    const end = control.selectionEnd ?? start;
    const nextToComposition = pending?.value === value && pending.end === start && start === end;
    const koreanKey = mode === 'text' && language === 'ko' && (initials.includes(key) || vowels.includes(key));
    const composing = koreanKey || (action === 'delete' && nextToComposition);
    let replacement = key;
    if (action === 'delete') {
      if (!start && !end) return;
      if (start === end) start--;
      replacement = nextToComposition ? deleteKorean(value[start]) : '';
    } else if (koreanKey && nextToComposition && start) {
      const combined = composeKorean(value[start - 1], key);
      if (combined) {
        start--;
        replacement = combined;
      }
    }
    const next = value.slice(0,start) + replacement + value.slice(end);
    if (next === value || (control.maxLength >= 0 && next.length > control.maxLength)) return;
    if (!composing) commitKorean(control);
    else if (!pending) control.dispatchEvent(new CompositionEvent('compositionstart', {bubbles:true}));
    control.value = next;
    const caret = start + replacement.length;
    if (control.selectionStart !== null) control.setSelectionRange(caret,caret);
    if (composing) pending = {value:control.value,end:caret};
    control.dispatchEvent(new InputEvent('input', {bubbles:true,isComposing:composing,
      inputType:action === 'delete' ? 'deleteContentBackward' : 'insertText', data:replacement}));
  }

  panel.addEventListener('pointerdown', event => {
    if (event.target.closest('button')) event.preventDefault();
  });
  panel.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !eligible(field)) return;
    const {keyAction:action} = button.dataset;
    const control = field;
    switch (action) {
      case 'done': {
        const search = control.enterKeyHint === 'search';
        close(true);
        if (search) control.form?.requestSubmit();
        break;
      }
      case 'layout':
        commitKorean();
        mode = mode === 'symbols' ? 'text' : 'symbols';
        uppercase = false;
        paint();
        break;
      case 'language':
        commitKorean();
        language = language === 'ko' ? 'en' : 'ko';
        mode = 'text';
        uppercase = false;
        paint();
        break;
      case 'shift':
        uppercase = !uppercase;
        paint();
        break;
      default:
        edit(action, action === 'space' ? ' ' : button.textContent);
    }
  });

  // Keep the layout steady between pressing and clicking a control.
  document.addEventListener('pointerdown', event => {
    pointerDown = desktop.matches && !panel.contains(event.target);
  }, true);
  document.addEventListener('pointerup', () => {
    if (pointerDown) setTimeout(() => {
      if (!pointerDown) return;
      pointerDown = false;
      const control = document.activeElement;
      if (eligible(control)) open(control);
      else if (!panel.contains(control)) close();
    }, 0);
  }, true);
  document.addEventListener('pointercancel', () => { pointerDown = false; }, true);
  document.addEventListener('focusin', event => {
    if (pointerDown || panel.contains(event.target) || restoringFocus) return;
    if (eligible(event.target)) open(event.target);
    else close();
  });
  document.addEventListener('click', event => {
    if (event.composedPath().includes(panel)) return;
    pointerDown = false;
    if (eligible(event.target)) {
      if (field === event.target) commitKorean();
      open(event.target);
    } else if (event.target.closest('label')?.control !== field) close();
  });
  document.addEventListener('focusout', event => {
    if (event.target === field && !panel.contains(event.relatedTarget)) commitKorean();
  }, true);
  document.addEventListener('beforeinput', event => {
    if (event.target === field) commitKorean();
  });
  document.addEventListener('keydown', event => {
    if (!field) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.target === field && ((mode === 'secure' && event.key === 'Tab' && !event.shiftKey) ||
      (event.altKey && event.key === 'ArrowDown'))) {
      event.preventDefault();
      panel.querySelector('.preview-keypad-row button')?.focus({preventScroll:true});
    }
  }, true);

  new MutationObserver(() => {
    if (field && !eligible(field)) close();
  }).observe(device, {subtree:true,childList:true,attributes:true,attributeFilter:['hidden','disabled','open','readonly','data-preview-pin']});
  desktop.addEventListener('change', () => {
    if (desktop.matches) return;
    close();
    const pin = device.querySelector('#account-pin[data-preview-pin]');
    if (pin) {
      pin.readOnly = false;
      pin.removeAttribute('data-preview-pin');
    }
  });
})();
