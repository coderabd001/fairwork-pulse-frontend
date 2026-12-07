"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getRole, fetchAuthSession } from "../../fairwork-auth";
import AdminNavbar from "../../Components/AdminNavbar";
import "./admincompanies.css";

function Icon({ name, size = 18, ...props }) {
  const paths = {
    search: (
      <>
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </>
    ),
    building: (
      <>
        <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
        <path d="M9 22v-4h6v4" />
        <path d="M8 6h.01" />
        <path d="M16 6h.01" />
        <path d="M12 6h.01" />
        <path d="M8 10h.01" />
        <path d="M16 10h.01" />
        <path d="M12 10h.01" />
        <path d="M8 14h.01" />
        <path d="M16 14h.01" />
        <path d="M12 14h.01" />
      </>
    ),
    user: (
      <>
        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </>
    ),
    location: (
      <>
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
        <circle cx="12" cy="10" r="3" />
      </>
    ),
    chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name] || paths.building}
    </svg>
  );
}


const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || ""
).replace(/\/+$/, "");


export default function AdminCompaniesPage() {
  const router = useRouter();
  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [reviewsList, setReviewsList] = useState([]);
  const [sortOrder, setSortOrder] = useState("Newest First");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formMode, setFormMode] = useState(null);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [newCompany, setNewCompany] = useState({ name: "", industry: "", location: "", description: "", website: "" });

  async function api(path, options = {}) {
    const session = await fetchAuthSession();
    const token = session.tokens?.idToken?.toString();
    if (!token) throw new Error("Your session has expired. Please sign in again.");
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) throw new Error(data.message || `Request failed (${res.status}).`);
    return data;
  }

  async function loadCompanies(preferredId = null) {
    const data = await api("/admin/companies");
    const list = (data.companies || []).map((c) => ({ ...c, id: c.companyId }));
    setCompanies(list);
    setSelectedCompany((prev) => list.find((c) => String(c.id) === String(preferredId || prev?.id)) || list[0] || null);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const role = await getRole();
        if (!active) return;
        if (role !== "ADMIN") { router.replace("/Login"); return; }
        await loadCompanies();
      } catch (e) { if (active) setError(e.message); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (!selectedCompany || selectedCompany.status === "INACTIVE") { setReviewsList([]); return; }
    let active = true;
    setReviewsList([]);
    setReviewsLoading(true);
    setPage(1);
    api(`/companies/${selectedCompany.id}/reviews`)
      .then((data) => {
        if (!active) return;
        setReviewsList((data.reviews || []).map((r) => ({
          id: r.reviewId,
          author: "Anonymous",
          date: r.submittedAt ? new Date(r.submittedAt).toLocaleDateString("en-GB") : "—",
          timestamp: r.submittedAt,
          rating: Number(r.rating) || 0,
          text: r.reviewText || "",
          response: r.employerResponse ? {
            date: r.employerResponse.respondedAt ? new Date(r.employerResponse.respondedAt).toLocaleDateString("en-GB") : "—",
            text: r.employerResponse.responseText || "",
          } : null,
        })));
      })
      .catch((e) => { if (active) setError(e.message); })
      .finally(() => { if (active) setReviewsLoading(false); });
    return () => { active = false; };
  }, [selectedCompany?.id, selectedCompany?.status]);

  async function handleAddCompany(e) {
    e.preventDefault();
    if (!newCompany.name.trim() || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const data = await api("/admin/companies", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCompany.name.trim(),
          industry: newCompany.industry.trim() || null,
          location: newCompany.location.trim() || null,
          description: newCompany.description.trim() || null,
          website: newCompany.website.trim() || null,
        }),
      });
      setFormMode(null);
      setNewCompany({ name: "", industry: "", location: "", description: "", website: "" });
      setNotice("Company created successfully.");
      await loadCompanies(data.company?.companyId);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function openForm(mode) {
    setError(""); setNotice(""); setConfirmDisable(false);
    if (mode === "edit" && !selectedCompany) return;
    setNewCompany(mode === "edit" ? {
      name: selectedCompany.name || "", industry: selectedCompany.industry || "",
      location: selectedCompany.location || "", description: selectedCompany.description || "",
      website: selectedCompany.website || "",
    } : { name: "", industry: "", location: "", description: "", website: "" });
    setFormMode(mode);
  }

  async function handleUpdateCompany(e) {
    e.preventDefault();
    if (!selectedCompany || busy || !newCompany.name.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/admin/companies/${selectedCompany.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(Object.entries(newCompany).map(([k, v]) => [k, v.trim() || null]))),
      });
      setFormMode(null);
      await loadCompanies(selectedCompany.id);
      setNotice("Company updated successfully.");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function handleDisableCompany() {
    if (!selectedCompany || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/admin/companies/${selectedCompany.id}`, { method: "DELETE" });
      setConfirmDisable(false); setFormMode(null);
      await loadCompanies(selectedCompany.id);
      setNotice("Company disabled successfully. It is no longer in the active directory.");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function handleReactivateCompany() {
    if (!selectedCompany || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/admin/companies/${selectedCompany.id}/reactivate`, { method: "PATCH" });
      await loadCompanies(selectedCompany.id);
      setNotice("Company reactivated successfully.");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const filteredCompanies = companies.filter((c) =>
    (statusFilter === "All" || c.status === statusFilter) && (
      (c.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.industry || "").toLowerCase().includes(searchQuery.toLowerCase())
    )
  );
  const sortedReviews = [...reviewsList].sort((a, b) => sortOrder === "Oldest First"
    ? new Date(a.timestamp) - new Date(b.timestamp)
    : new Date(b.timestamp) - new Date(a.timestamp));
  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(sortedReviews.length / pageSize));
  const visibleReviews = sortedReviews.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="fwpAdminCompanies-shell">
      {/* Centralized Admin Navigation */}
      <AdminNavbar />

      <div className="fwpAdminCompanies-body">
        {/* Main Content Area */}
        <main className="fwpAdminCompanies-main">
          <div className="fwpAdminCompanies-titleRow">
            <h1>Company Management</h1>
            <p>Manage registered companies and review their published employee feedback</p>
          </div>

          {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
          {notice && <p role="status">{notice}</p>}
          {loading && <p>Loading companies...</p>}
          <div className="fwpCompanyToolbar">
            <button type="button" className="fwpWriteReviewActionBtn" onClick={() => formMode === "add" ? setFormMode(null) : openForm("add")}>Add Company</button>
          </div>
          {formMode && (
            <section className="fwpCompanyManagePanel" aria-label={formMode === "add" ? "Add company" : "Update company"}>
              <div className="fwpCompanyManageHeading">
                <div><h3>{formMode === "add" ? "Add New Company" : `Update ${selectedCompany?.name}`}</h3><p>{formMode === "add" ? "Create a company in the directory." : "Change the company details stored in the database."}</p></div>
                <button type="button" className="fwpCompanyCloseBtn" onClick={() => setFormMode(null)} aria-label="Close form">×</button>
              </div>
              <form onSubmit={formMode === "add" ? handleAddCompany : handleUpdateCompany}>
                <div className="fwpCompanyFormGrid">
                  <label>Company name <span>*</span><input required maxLength={150} value={newCompany.name} onChange={(e) => setNewCompany((p) => ({ ...p, name: e.target.value }))} placeholder="Company name" /></label>
                  <label>Industry<input maxLength={100} value={newCompany.industry} onChange={(e) => setNewCompany((p) => ({ ...p, industry: e.target.value }))} placeholder="e.g. Technology" /></label>
                  <label>Location<input maxLength={150} value={newCompany.location} onChange={(e) => setNewCompany((p) => ({ ...p, location: e.target.value }))} placeholder="e.g. Cambridge, UK" /></label>
                  <label>Website<input type="url" maxLength={255} value={newCompany.website} onChange={(e) => setNewCompany((p) => ({ ...p, website: e.target.value }))} placeholder="https://example.com" /></label>
                  <label className="fwpCompanyFormWide">Description<textarea maxLength={10000} rows={3} value={newCompany.description} onChange={(e) => setNewCompany((p) => ({ ...p, description: e.target.value }))} placeholder="Brief description (optional)" /></label>
                </div>
                <div className="fwpCompanyFormActions">
                  <button type="button" className="fwpCompanySecondaryBtn" onClick={() => setFormMode(null)} disabled={busy}>Cancel</button>
                  <button type="submit" className="fwpCompanyPrimaryBtn" disabled={busy}>{busy ? "Saving..." : formMode === "add" ? "Save Company" : "Save Changes"}</button>
                </div>
              </form>
            </section>
          )}
          {confirmDisable && selectedCompany && (
            <section className="fwpCompanyDisablePanel" role="alertdialog" aria-labelledby="fwpDisableTitle" aria-describedby="fwpDisableDescription">
              <h3 id="fwpDisableTitle">Disable {selectedCompany.name}?</h3>
              <p id="fwpDisableDescription">This will mark the company inactive and remove it from the active company directory. Its database record is not permanently deleted.</p>
              <div className="fwpCompanyFormActions">
                <button type="button" className="fwpCompanySecondaryBtn" onClick={() => setConfirmDisable(false)} disabled={busy}>Cancel</button>
                <button type="button" className="fwpCompanyDangerBtn" onClick={handleDisableCompany} disabled={busy}>{busy ? "Disabling..." : "Yes, Disable Company"}</button>
              </div>
            </section>
          )}
          <div className="fwpCompaniesSplitWrapper">
            {/* Left Column: Search & Company List */}
            <div className="fwpCompanySearchCol">
              <div className="fwpSearchCardHeader">
                <h3>Search Companies</h3>
              </div>

              <div className="fwpCompanySearchInput">
                <Icon name="search" size={14} />
                <input
                  type="text"
                  placeholder="Search for a company..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="fwpCompanyStatusFilter">
              <label htmlFor="companyStatusFilter">Status</label>
              <select id="companyStatusFilter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="All">All companies</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
            <div className="fwpCompanyList">
                {!loading && filteredCompanies.length === 0 && <p>No companies found.</p>}
                {filteredCompanies.map((comp) => (
                  <div
                    key={comp.id}
                    className={`fwpCompanyItemCard ${selectedCompany?.id === comp.id ? "selected" : ""}`}
                    onClick={() => setSelectedCompany(comp)}
                  >
                    <div className="fwpCompanyItemIcon">
                      <Icon name="building" size={18} />
                    </div>
                    <div className="fwpCompanyItemInfo">
                      <strong>{comp.name}</strong>
                      <small>{comp.industry} <span className={`fwpCompanyStatusBadge ${comp.status === "INACTIVE" ? "inactive" : "active"}`}>{comp.status}</span></small>
                    </div>
                    <span className="fwpArrow">&rsaquo;</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Company Header & Reviews Feed */}
            <div className="fwpCompanyDetailsCol">
              {selectedCompany ? (<>
              {/* Selected Company Header Card */}
              <div className="fwpSelectedCompanyHeaderCard">
                <div className="fwpSelectedCompanyMeta">
                  <div className="fwpBigBuildingIcon">
                    <Icon name="building" size={24} />
                  </div>
                  <div>
                    <h2>{selectedCompany.name}</h2>
                    <div className="fwpLocationIndustryInfo">
                      <span className="upperTag">{(selectedCompany.industry || "Other").toUpperCase()}</span>
                      <span className="dotSeparator">•</span>
                      <span className="locationText">
                        <Icon name="location" size={13} /> {selectedCompany.location}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="fwpCompanyHeaderActions">
                  {selectedCompany.status === "INACTIVE" ? (
                    <button type="button" className="fwpCompanyReactivateBtn" disabled={busy} onClick={handleReactivateCompany}>{busy ? "Reactivating..." : "Reactivate Company"}</button>
                  ) : (<>
                    <button type="button" className="fwpCompanyEditBtn" onClick={() => openForm("edit")}>Edit Company</button>
                    <button type="button" className="fwpCompanyDisableBtn" onClick={() => { setFormMode(null); setConfirmDisable(true); }}>Disable Company</button>
                  </>)}
                </div>
              </div>

              {/* Reviews Section Header */}
              {selectedCompany.status === "INACTIVE" && <p className="fwpCompanyInactiveNotice">This company is inactive. Reactivate it to view its published reviews here.</p>}
              <div className="fwpReviewsFeedBar">
                <div>
                  <h3>Employee Reviews</h3>
                  <small>Anonymous reviews from current and former employees</small>
                </div>

                <select value={sortOrder} onChange={(e) => { setSortOrder(e.target.value); setPage(1); }} className="fwpReviewsSortSelect">
                  <option>Newest First</option>
                  <option>Oldest First</option>
                </select>
              </div>

              {/* Reviews Feed List */}
              <div className="fwpAdminReviewsList">
                {reviewsLoading && <p>Loading reviews...</p>}
                {!reviewsLoading && visibleReviews.length === 0 && <p>No approved reviews for this company.</p>}
                {visibleReviews.map((rev) => (
                  <div key={rev.id} className="fwpAdminReviewCard">
                    <div className="fwpReviewCardTopMeta">
                      <div className="fwpAuthorRow">
                        <div className="fwpUserAvatarCircle">
                          <Icon name="user" size={16} />
                        </div>
                        <div>
                          <strong>{rev.author}</strong>
                          <small>{rev.date}</small>
                        </div>
                      </div>

                      <div className="fwpStarRating">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <span key={s} className={s <= rev.rating ? "active" : ""}>★</span>
                        ))}
                      </div>
                    </div>

                    <p className="fwpReviewText">&ldquo;{rev.text}&rdquo;</p>

                    {rev.response && (
                      <div className="fwpEmployerResponseBox">
                        <div className="fwpRespHeader">
                          <span>
                            <Icon name="chat" size={12} /> Employer Response
                          </span>
                          <small>{rev.response.date}</small>
                        </div>
                        <p>{rev.response.text}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Pagination */}
              <div className="fwpPaginationFooter">
                <span>Showing {sortedReviews.length ? (page - 1) * pageSize + 1 : 0}-{Math.min(page * pageSize, sortedReviews.length)} of {sortedReviews.length} reviews</span>
                <div className="fwpPageNav">
                  <button type="button" className="fwpPageNavBtn" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>&lsaquo;</button>
                  {Array.from({ length: totalPages }, (_, i) => <button key={i} type="button" className={`fwpPageNavBtn ${page === i + 1 ? "active" : ""}`} onClick={() => setPage(i + 1)}>{i + 1}</button>)}
                  <button type="button" className="fwpPageNavBtn" disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>&rsaquo;</button>
                </div>
              </div>
              </>) : <p>Select a company to view its reviews.</p>}
            </div>
          </div>

          {/* Footer */}
          <footer className="fwpAdminCompaniesFooter">
            <span>FairWork Pulse — A fairer workplace for everyone</span>
           
          </footer>
        </main>
      </div>
    </div>
  );
}
