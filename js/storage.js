/* =========================================================
   신청 데이터 저장소
   ---------------------------------------------------------
   지금은 브라우저(localStorage)에 저장해요.
   구글 시트나 데이터베이스와 연결하려면 이 파일의 함수 안쪽만 바꾸면 돼요.
   화면 코드(app.js)는 Storage.saveApplication(record) 처럼 이 모듈만 불러요.

   구글 시트 연결 예시 (Apps Script 웹앱):
     async function saveApplication(record) {
       const res = await fetch('https://script.google.com/macros/s/.../exec', {
         method: 'POST',
         headers: { 'Content-Type': 'text/plain;charset=utf-8' },
         body: JSON.stringify({ type: 'application', ...record })
       });
       if (!res.ok) throw new Error('저장 실패');
       return record;
     }
     async function listApplications(eventId) {
       const res = await fetch('https://script.google.com/macros/s/.../exec?eventId=' + eventId);
       return res.json();
     }
   ========================================================= */

const Storage = (() => {
  const KEY_APPLICATIONS = 'ceo101.applications.v1';
  const KEY_NOTIFY = 'ceo101.notify.v1';

  function read(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function write(key, list) {
    localStorage.setItem(key, JSON.stringify(list));
  }

  /** 신청서 한 건 저장. 성공하면 저장된 record 를 그대로 돌려줘요. */
  async function saveApplication(record) {
    const list = read(KEY_APPLICATIONS);
    list.push(record);
    write(KEY_APPLICATIONS, list);
    return record;
  }

  /** 회차별 신청 목록. eventId 를 생략하면 전체. */
  async function listApplications(eventId) {
    const list = read(KEY_APPLICATIONS);
    return eventId ? list.filter(r => r.eventId === eventId) : list;
  }

  /** 신청 id 로 한 건 찾기 (신청 완료 화면에서 써요). */
  async function getApplication(id) {
    return read(KEY_APPLICATIONS).find(r => r.id === id) || null;
  }

  /** 다음 회차 알림 신청 저장. */
  async function saveNotifyRequest(record) {
    const list = read(KEY_NOTIFY);
    list.push(record);
    write(KEY_NOTIFY, list);
    return record;
  }

  async function listNotifyRequests() {
    return read(KEY_NOTIFY);
  }

  /** 테스트용: 이 브라우저의 신청 데이터를 모두 지워요. */
  async function clearAll() {
    localStorage.removeItem(KEY_APPLICATIONS);
    localStorage.removeItem(KEY_NOTIFY);
  }

  return { saveApplication, listApplications, getApplication, saveNotifyRequest, listNotifyRequests, clearAll };
})();
