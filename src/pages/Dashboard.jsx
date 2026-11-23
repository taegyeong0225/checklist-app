// 대시보드 페이지 (폴더별/설비별 종합 현황 지원)
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { folderDB, equipmentDB, checklistDB, resultDB } from '../utils/db';
import { calcProgress, formatDateTime } from '../utils/helpers';
import { AlertTriangle, CheckCircle, Clock, Server, Folder } from 'lucide-react';

export default function Dashboard() {
  const [folders, setFolders] = useState([]);
  const [equipments, setEquipments] = useState([]);
  const [stats, setStats] = useState({ total: 0, done: 0, ng: 0, pending: 0, folderCount: 0 });
  const [equipmentStats, setEquipmentStats] = useState([]);
  const [ngItems, setNgItems] = useState([]);
  const [ngCategoryFilter, setNgCategoryFilter] = useState('all');
  const [ngViewMode, setNgViewMode] = useState('item'); // 'item' | 'equipment'
  const navigate = useNavigate();

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const [fds, eqs, allCls, allRs] = await Promise.all([
      folderDB.getAll(),
      equipmentDB.getAll(),
      checklistDB.getAll(),
      resultDB.getAll(),
    ]);

    setFolders(fds);
    setEquipments(eqs);

    let doneEq = 0;
    let totalNg = 0;
    let totalPending = 0;
    const collectedNgItems = [];

    const eqStats = eqs.map((eq) => {
      const cls = allCls.filter((c) => c.equipmentId === eq.id);
      const parentFolder = fds.find((f) => f.id === eq.folderId);
      if (cls.length === 0) {
        return { eq, parentFolder, pct: 0, ng: 0, pending: 0, hasChecklist: false };
      }
      const cl = cls[cls.length - 1];
      const rs = allRs.filter((r) => r.checklistId === cl.id);
      const prog = calcProgress(cl, rs);
      for (const result of rs.filter((item) => item.status === 'ng')) {
        const category = (cl.categories || []).find((item) => (item.items || []).some((entry) => String(entry.id) === String(result.itemId)));
        const item = category?.items?.find((entry) => String(entry.id) === String(result.itemId));
        if (item) collectedNgItems.push({ eq, parentFolder, cl, categoryName: category.name, item, result });
      }
      if (prog.pct === 100) doneEq++;
      totalNg += prog.ng;
      totalPending += prog.pending;
      return { eq, parentFolder, cl, pct: prog.pct, ng: prog.ng, pending: prog.pending, hasChecklist: true };
    });

    setEquipmentStats(eqStats);
    setNgItems(collectedNgItems);
    setStats({
      total: eqs.length,
      done: doneEq,
      ng: totalNg,
      pending: totalPending,
      folderCount: fds.length,
    });
  }

  const ngCategories = [];
  for (const { categoryName } of ngItems) {
    const name = categoryName || '(미분류)';
    const found = ngCategories.find((c) => c.name === name);
    if (found) found.count++;
    else ngCategories.push({ name, count: 1 });
  }
  const activeNgFilter = ngCategoryFilter !== 'all' && ngCategories.some((c) => c.name === ngCategoryFilter) ? ngCategoryFilter : 'all';
  const filteredNgItems = activeNgFilter === 'all'
    ? ngItems
    : ngItems.filter(({ categoryName }) => (categoryName || '(미분류)') === activeNgFilter);

  // 설비별 묶음 보기
  const ngGroups = [];
  for (const entry of filteredNgItems) {
    const found = ngGroups.find((g) => g.eq.id === entry.eq.id);
    if (found) found.items.push(entry);
    else ngGroups.push({ eq: entry.eq, parentFolder: entry.parentFolder, items: [entry] });
  }

  return (
    <div>
      {/* 통계 카드 */}
      <div className="stats-grid">
        <div className="stat-card">
          <Folder size={24} style={{ color: '#f59e0b', marginBottom: 8 }} />
          <div className="stat-value">{stats.folderCount}</div>
          <div className="stat-label">메인 설비 그룹</div>
        </div>
        <div className="stat-card">
          <Server size={24} style={{ color: 'var(--color-primary)', marginBottom: 8 }} />
          <div className="stat-value">{stats.total}</div>
          <div className="stat-label">전체 단위 설비</div>
        </div>
        <div className="stat-card ok">
          <CheckCircle size={24} style={{ color: 'var(--color-ok)', marginBottom: 8 }} />
          <div className="stat-value">{stats.done}</div>
          <div className="stat-label">점검 완료</div>
        </div>
        <div className="stat-card ng">
          <AlertTriangle size={24} style={{ color: 'var(--color-ng)', marginBottom: 8 }} />
          <div className="stat-value">{stats.ng}</div>
          <div className="stat-label">이상 항목</div>
        </div>
      </div>

      {/* 설비별 현황 */}
      <div className="card" style={{ marginBottom: 20, borderColor: stats.ng > 0 ? '#fecaca' : undefined }}>
        <div className="card-header">
          <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <AlertTriangle size={18} color="var(--color-ng)" /> 전체 설비 이상 항목
            <span className="badge badge-ng">{filteredNgItems.length}{activeNgFilter !== 'all' ? ` / ${ngItems.length}` : ''}</span>
          </span>
          {ngItems.length > 0 && (
            <div style={{ display: 'flex', gap: 4 }}>
              <button className={`btn btn-sm ${ngViewMode === 'item' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setNgViewMode('item')}>항목별</button>
              <button className={`btn btn-sm ${ngViewMode === 'equipment' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setNgViewMode('equipment')}>설비별</button>
            </div>
          )}
        </div>

        {ngCategories.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            <button
              className={`btn btn-sm ${activeNgFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setNgCategoryFilter('all')}
            >
              전체 ({ngItems.length})
            </button>
            {ngCategories.map(({ name, count }) => (
              <button
                key={name}
                className={`btn btn-sm ${activeNgFilter === name ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setNgCategoryFilter(name)}
              >
                {name} ({count})
              </button>
            ))}
          </div>
        )}

        {ngItems.length === 0 ? (
          <div style={{ padding: '8px 0', color: 'var(--color-text-muted)', fontSize: 14 }}>현재 기록된 이상 항목이 없습니다.</div>
        ) : ngViewMode === 'equipment' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {ngGroups.map(({ eq, parentFolder, items }) => (
              <div key={eq.id} style={{ border: '1px solid #fecaca', borderRadius: 8, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'var(--color-ng-bg, #fef2f2)', flexWrap: 'wrap' }}>
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span title={eq.workType === 'trip' ? '출장 작업 (TURN ON 완료)' : (eq.turnOnDate ? `TURN ON ${eq.turnOnDate}` : 'TURN ON 미설정')} style={{ width: 9, height: 9, borderRadius: '50%', background: (eq.turnOnDate || eq.workType === 'trip') ? 'var(--color-ok)' : 'var(--color-ng)' }} />{eq.name}</strong>
                  {parentFolder && <span style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>{parentFolder.name}</span>}
                  <span className="badge badge-ng">{items.length}</span>
                  <button className="btn btn-sm btn-secondary" style={{ marginLeft: 'auto' }} onClick={() => navigate(`/equipments/${eq.id}`)}>설비 보기 →</button>
                </div>
                {items.map(({ cl, categoryName, item, result }) => (
                  <button
                    key={`${cl.id}-${item.id}`}
                    className="btn btn-secondary"
                    style={{ width: '100%', justifyContent: 'flex-start', display: 'flex', alignItems: 'flex-start', gap: 10, textAlign: 'left', padding: '10px 14px', border: 'none', borderTop: '1px solid var(--color-border)', borderRadius: 0 }}
                    onClick={() => navigate(`/equipments/${eq.id}/checklist/${cl.id}`)}
                  >
                    <AlertTriangle size={15} color="var(--color-ng)" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span style={{ flex: 1 }}>
                      <span style={{ fontSize: 14 }}>{categoryName} · {item.name}</span>
                      {(result.note || result.inspector || result.updatedAt) && (
                        <span style={{ display: 'block', marginTop: 3, color: 'var(--color-text-muted)', fontSize: 12 }}>
                          {[result.note, result.inspector, result.updatedAt && formatDateTime(result.updatedAt)].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--color-primary)', whiteSpace: 'nowrap' }}>체크하기 →</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredNgItems.map(({ eq, parentFolder, cl, categoryName, item, result }) => (
              <button
                key={`${cl.id}-${item.id}`}
                className="btn btn-secondary"
                style={{ justifyContent: 'flex-start', display: 'flex', alignItems: 'flex-start', gap: 10, textAlign: 'left', padding: '12px 14px', borderColor: '#fecaca' }}
                onClick={() => navigate(`/equipments/${eq.id}/checklist/${cl.id}`)}
              >
                <AlertTriangle size={18} color="var(--color-ng)" style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ flex: 1 }}>
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span title={eq.workType === 'trip' ? '출장 작업 (TURN ON 완료)' : (eq.turnOnDate ? `TURN ON ${eq.turnOnDate}` : 'TURN ON 미설정')} style={{ width: 9, height: 9, borderRadius: '50%', background: (eq.turnOnDate || eq.workType === 'trip') ? 'var(--color-ok)' : 'var(--color-ng)' }} />{eq.name}</strong>
                  {parentFolder && <span style={{ color: 'var(--color-text-muted)' }}> · {parentFolder.name}</span>}
                  <span style={{ display: 'block', marginTop: 3, fontSize: 14 }}>{categoryName} · {item.name}</span>
                  {(result.note || result.inspector || result.updatedAt) && (
                    <span style={{ display: 'block', marginTop: 4, color: 'var(--color-text-muted)', fontSize: 12 }}>
                      {[result.note, result.inspector, result.updatedAt && formatDateTime(result.updatedAt)].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
                <span style={{ fontSize: 12, color: 'var(--color-primary)', whiteSpace: 'nowrap' }}>체크하기 →</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">설비별 점검 현황</span>
          <button className="btn btn-primary btn-sm" onClick={() => navigate('/equipments')}>
            + 설비 관리
          </button>
        </div>

        {equipmentStats.length === 0 ? (
          <div className="empty-state">
            <Server size={48} />
            <p>등록된 설비가 없습니다.</p>
            <p style={{ marginTop: 8 }}>설비 목록에서 메인 설비 폴더 또는 단위 설비를 추가하세요.</p>
            <button
              className="btn btn-primary"
              style={{ marginTop: 16 }}
              onClick={() => navigate('/equipments')}
            >
              설비 추가하기
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>메인 그룹 (폴더)</th>
                  <th>단위 설비명</th>
                  <th>진행률</th>
                  <th>이상</th>
                  <th>상태</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {equipmentStats.map(({ eq, parentFolder, pct, ng, pending, hasChecklist }) => (
                  <tr key={eq.id}>
                    <td>
                      {parentFolder ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: '#334155' }}>
                          <Folder size={14} color="#f59e0b" /> {parentFolder.name}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>- (단독 설비)</span>
                      )}
                    </td>
                    <td style={{ fontWeight: 600 }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span title={eq.workType === 'trip' ? '출장 작업 (TURN ON 완료)' : (eq.turnOnDate ? `TURN ON ${eq.turnOnDate}` : 'TURN ON 미설정')} style={{ width: 9, height: 9, borderRadius: '50%', background: (eq.turnOnDate || eq.workType === 'trip') ? 'var(--color-ok)' : 'var(--color-ng)' }} />{eq.name}</span></td>
                    <td style={{ minWidth: 140 }}>
                      {hasChecklist ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div className="progress-bar" style={{ flex: 1 }}>
                            <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <span style={{ fontSize: 13, minWidth: 36 }}>{pct}%</span>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>미점검</span>
                      )}
                    </td>
                    <td>
                      {ng > 0 ? (
                        <span className="badge badge-ng">{ng}</span>
                      ) : '-'}
                    </td>
                    <td>
                      {pending > 0 ? (
                        <span className="badge badge-pending">진행 중</span>
                      ) : hasChecklist ? (
                        <span className="badge badge-ok">완료</span>
                      ) : (
                        <span className="badge badge-na">체크리스트 미생성</span>
                      )}
                    </td>
                    <td>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => navigate(`/equipments/${eq.id}`)}
                      >
                        상세보기
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
