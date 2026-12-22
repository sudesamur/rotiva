(function () {
  "use strict";
  const { PlannerClient, PlannerUi } = window;
  const form = document.querySelector("#planner-form");
  const regionSelect = document.querySelector("#region");
  const interestOptions = document.querySelector("#interest-options");
  const activitySection = document.querySelector("#activity-selector");
  const activityOptions = document.querySelector("#activity-options");
  const result = document.querySelector("#result");
  const button = document.querySelector("#plan-button");
  const formError = document.querySelector("#form-error");
  const plannerText = document.querySelector("#planner-text");
  const interpretButton = document.querySelector("#interpret-button");
  const interpretFeedback = document.querySelector("#interpret-feedback");

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
  }

  function setError(message) {
    formError.hidden = !message;
    formError.textContent = message || "";
  }

  function setInterpretFeedback(content) {
    interpretFeedback.hidden = !content;
    interpretFeedback.innerHTML = content || "";
  }

  function selectedInterests() {
    return [...interestOptions.querySelectorAll("input:checked")].map((input) => input.value);
  }

  function selectedActivities() {
    return [...activityOptions.querySelectorAll("input:checked")].map((input) => ({ placeId: input.dataset.placeId, activityId: input.value }));
  }

  function renderInterests() {
    interestOptions.innerHTML = PlannerUi.INTEREST_OPTIONS.map(([value, label]) => `<label class="chip"><input type="checkbox" value="${value}" ${["history", "museum", "culture"].includes(value) ? "checked" : ""} />${label}</label>`).join("");
  }

  function activityCost(activity) {
    const cost = activity.cost || {};
    const certainty = cost.costConfidence === "verified" ? "Kayıtlı fiyat" : "Tahmini fiyat";
    if (Number.isFinite(cost.costTRY)) return `${certainty}: ${cost.costTRY} TL`;
    if (Number.isFinite(cost.costMinTRY) && Number.isFinite(cost.costMaxTRY)) return `Fiyat aralığı: ${cost.costMinTRY}–${cost.costMaxTRY} TL`;
    return "Maliyet bilinmiyor";
  }

  const retry = document.querySelector("#retry");
  const review = document.querySelector("#review");
  let version = 0;
  function invalidate() {
    version++;
    retry.hidden = true;
    result.innerHTML = "";
    setError("");
  }
  function preview() {
    const minutes = document.querySelector("#availableMinutes").value;
    const budget = document.querySelector("#budgetTRY").value;
    const names = [...activityOptions.querySelectorAll("input:checked")].map(x=>x.value);
    review.textContent = [regionSelect.value || "Bölge seçin", minutes ? minutes+" dk" : "Süre girin",
      budget ? budget+" TL" : "Bütçe belirtilmedi", selectedInterests().join(", "), document.querySelector("#walkingPreference").value,
      names.join(", ") || "Çok aktiviteli mekânlar için ziyaret türü seçin."].filter(Boolean).join(" · ");
  }
  form.addEventListener("input", () => { invalidate(); preview(); setInterpretFeedback(""); });
  plannerText.addEventListener("input", () => {invalidate(); setInterpretFeedback("");});
  let activityRequest = 0;
  async function loadActivities() {
    invalidate(); preview(); const requestId = ++activityRequest;
    setError("");
    result.innerHTML = '<p class="empty-state">Bölge seçimi güncellendi. Yeni bir plan oluşturabilirsiniz.</p>';
    activitySection.hidden = true;
    activityOptions.innerHTML = ""; preview();
    if (!regionSelect.value) return;
    try {
      const response = await PlannerClient.getActivityPlaces(regionSelect.value);
      if (requestId !== activityRequest) return;
      if (response.places.length === 0) {
        activityOptions.innerHTML = '<p role="status">Bu bölgede gösterilecek mekân veya aktivite bulunamadı. Bölge alanından başka bir bölge seçebilirsiniz.</p>';
        activitySection.hidden = false;
        return;
      }
      activityOptions.innerHTML = response.places.map((place) => `<details class="activity-place"><summary class="activity-place-name">${escapeHtml(place.name)}</summary><p>Kategori: ${escapeHtml(place.category || "Bilinmiyor")} — ${place.durationMinutes == null ? "Ziyaret süresi bilinmiyor; aktivite ayrıntılarını inceleyin." : `${escapeHtml(place.durationMinutes)} dk`} — ${escapeHtml(activityCost(place))}</p><p>${place.openingHoursStatus === "verified" ? "Açılış saatleri veri kaydında doğrulanmış; ziyaret öncesi kontrol edin." : "Açılış saatleri bilinmiyor veya doğrulanmamış; açık olduğu varsayılmaz."} ${place.geocodeStatus === "verified" ? "" : "Konum doğrulanmamış; otomatik rotaya alınmaz."}</p>${place.activities.map((activity) => `<label class="activity-choice">${place.activities.length > 1 ? `<input type="checkbox" data-place-id="${escapeHtml(place.id)}" value="${escapeHtml(activity.activityId)}" />` : ""}<span class="activity-choice-content"><strong>${escapeHtml(activity.name || "Aktivite adı bilinmiyor")}</strong><span>${activity.durationMinutes ?? "Süre bilinmiyor"}${activity.durationMinutes != null ? " dk" : ""} · ${escapeHtml(activityCost(activity))}</span></span></label>`).join("") || '<p>Aktivite bilgisi bilinmiyor.</p>'}</details>`).join("");
      activitySection.hidden = false;
    } catch (error) {
      if (requestId === activityRequest) { setError("Aktiviteler yüklenemedi."); retry.hidden=false; retry.onclick=loadActivities; }
    }
  }

  function costText(cost) {
    if (cost.type === "unknownCost") return "Maliyet bilinmiyor";
    if (cost.rangeTRY?.min === cost.rangeTRY?.max) return `${cost.rangeTRY.min} TL`;
    if (cost.rangeTRY) return `${cost.rangeTRY.min}–${cost.rangeTRY.max} TL`;
    return "Maliyet belirsiz";
  }

  function renderResult(response) {
    if (response.itinerary.length === 0) {
      result.innerHTML = "<p class=\"empty-state\">Verilen süre ve kısıtlarla uygun rota oluşturulamadı.</p>";
      return;
    }
    const summary = response.summary;
    const warnings = (response.warnings || []).map((warning) => `<li>${escapeHtml(PlannerUi.warningText(warning.code))}</li>`).join("");
    const metric = (value, label) => `<div class="metric"><strong>${escapeHtml(value ?? "Bilinmiyor")}</strong><span>${escapeHtml(label)}</span></div>`;
    const costStatus = summary.unknownCostCount > 0 ? `${summary.unknownCostCount} maliyet bilinmiyor` : (summary.knownCostTRY != null ? `${summary.knownCostTRY} TL` : "Bilinmiyor");
    const stops = response.itinerary.map((stop) => { const timing = stop.arrivalTime && stop.departureTime ? `${stop.arrivalTime} – ${stop.departureTime}` : "Saat bilgisi bilinmiyor"; const visit = stop.visitMinutes != null ? `${stop.visitMinutes} dk ziyaret` : "Ziyaret süresi bilinmiyor"; const walk = stop.walkingMinutesFromPrevious != null ? `${stop.walkingMinutesFromPrevious} dk yürüyüş` : "Yürüyüş bilgisi bilinmiyor"; const reasons = (stop.selectionReasons || []).map((reason) => `<li>${escapeHtml(PlannerUi.reasonText(reason))}</li>`).join(""); const notices = [stop.scheduleEligible === null ? "Açık saat bilgisi doğrulanmamış." : "", stop.cost?.type === "unknownCost" ? "Maliyet bilgisi bilinmiyor." : ""].filter(Boolean).map((text) => `<span>${text}</span>`).join(""); return `<article class="stop"><span class="stop-order">${stop.order}</span><div class="stop-content"><div class="stop-title"><p class="stop-category">${escapeHtml(stop.category || "Kategori bilinmiyor")}</p><h3>${escapeHtml(stop.placeName)}</h3>${stop.activityName ? `<p class="activity-name">${escapeHtml(stop.activityName)}</p>` : ""}</div><div class="stop-meta"><span>${escapeHtml(timing)}</span><span>${escapeHtml(visit)}</span><span>${escapeHtml(walk)}</span><span>${escapeHtml(costText(stop.cost || {}))}</span></div>${notices ? `<div class="stop-notices">${notices}</div>` : ""}${reasons ? `<details><summary>Neden önerildi?</summary><ul>${reasons}</ul></details>` : ""}</div></article>`; }).join("");
    result.innerHTML = `<section class="summary"><div class="result-heading"><div><p class="section-kicker">Günlük planın</p><h2>Rota özeti</h2></div><span class="score-badge">Skor ${escapeHtml(summary.routeScore ?? "Bilinmiyor")}</span></div><div class="summary-grid">${metric(summary.stopCount != null ? `${summary.stopCount} durak` : null, "Durak")}${metric(summary.totalDistanceKm != null ? `${summary.totalDistanceKm} km` : null, "Yürüme mesafesi")}${metric(summary.totalWalkingMinutes != null ? `${summary.totalWalkingMinutes} dk` : null, "Yürüme süresi")}${metric(summary.totalVisitMinutes != null ? `${summary.totalVisitMinutes} dk` : null, "Ziyaret süresi")}${metric(summary.remainingMinutes != null ? `${summary.remainingMinutes} dk` : null, "Kalan süre")}${metric(costStatus, "Maliyet durumu")}</div></section>${warnings ? `<section class="warnings"><div><p class="section-kicker">Bilgi</p><h2>Plan notları</h2></div><ul>${warnings}</ul></section>` : ""}<section class="stops"><div class="stops-heading"><p class="section-kicker">Duraklar</p><h2>Günün rotası</h2></div>${stops}</section>`;
    const budget = response.requestSummary?.budgetTRY;
    const range = summary.uncertainCostRange;
    result.innerHTML += `<section class="warnings budget-summary"><h2>Bütçe ve belirsizlik</h2><p>Bütçe: ${Number.isFinite(budget) ? `${escapeHtml(budget)} TL` : "Belirtilmedi"}. Bilinen maliyet alt toplamı: ${escapeHtml(summary.knownCostTRY ?? "Bilinmiyor")} TL.</p><p>Tahmini maliyet aralığı: ${range ? `${escapeHtml(range.min)}–${escapeHtml(range.max)} TL` : "Yok"}. Ücreti bilinmeyen durak sayısı: ${escapeHtml(summary.unknownCostCount ?? 0)}.</p><p>Bilinen alt toplam kesin gezi maliyeti değildir. Bilinmeyen veya tahmini ücretler varsa kesin kalan bütçe hesaplanamaz; bilinmeyen ücretler ücretsiz sayılmaz.</p></section>`;
  }

  async function loadRegions() {
    const response = await PlannerClient.getRegions();
    regionSelect.innerHTML = response.regions.map((region) => `<option value="${escapeHtml(region.id)}">${escapeHtml(region.name)}</option>`).join("");
    const demo = response.regions.find((region) => region.id === "sultanahmet-eminonu");
    regionSelect.value = (demo || response.regions[0]).id;
    await loadActivities();
  }

  function startLocationFromForm() {
    return { lat: Number(document.querySelector("#startLat").value), lng: Number(document.querySelector("#startLng").value) };
  }

  function clarificationLabel(field) {
    return ({ region: "Bölge", availableMinutes: "Gezi süresi", startLocation: "Başlangıç konumu" })[field] || field;
  }

  function ambiguityLabel(value) {
    return ({ unsupported_region: "Yazdığınız bölge henüz desteklenmiyor.", ambiguous_start_time: "Başlangıç saati kesin değil.", activity_not_found: "İstenen aktivite bulunamadı.", activity_ambiguous: "İstenen aktivite birden fazla sonuçla eşleşiyor." })[value] || value;
  }

  async function applyInterpretation(response) {
    const values = PlannerUi.interpretedFormValues(response.intent);
    regionSelect.value = "";
    document.querySelector("#availableMinutes").value = "";
    document.querySelector("#budgetTRY").value = "";
    document.querySelector("#walkingPreference").value = "normal";
    document.querySelector("#plannedStartTime").value = "10:00";
    if (values.region && [...regionSelect.options].some((option) => option.value === values.region)) regionSelect.value = values.region;
    if (Object.hasOwn(values, "availableMinutes")) document.querySelector("#availableMinutes").value = values.availableMinutes;
    if (Object.hasOwn(values, "budgetTRY")) document.querySelector("#budgetTRY").value = values.budgetTRY;
    if (Object.hasOwn(values, "walkingPreference")) document.querySelector("#walkingPreference").value = values.walkingPreference;
    if (Object.hasOwn(values, "plannedStartTime")) document.querySelector("#plannedStartTime").value = values.plannedStartTime;
    [...interestOptions.querySelectorAll("input")].forEach((input) => { input.checked = values.interests.includes(input.value); });
    const expected = version + 1;
    await loadActivities();
    if (expected !== version) return;
    const selected = new Set(response.resolvedActivities.map((item) => `${item.placeId}:${item.activityId}`));
    [...activityOptions.querySelectorAll("input")].forEach((input) => { input.checked = selected.has(`${input.dataset.placeId}:${input.value}`); });
    preview();
    const messages = [];
    if (response.missingFields.length) messages.push(`Eksik bilgi: ${response.missingFields.map(clarificationLabel).join(", ")}.`);
    response.ambiguities.forEach((ambiguity) => messages.push(ambiguityLabel(ambiguity)));
    if (!messages.length) messages.push("Yorumlanan bilgiler forma aktarıldı. İsterseniz alanları düzenleyip plan oluşturabilirsiniz.");
    setInterpretFeedback(messages.map((message) => `<p>${escapeHtml(message)}</p>`).join(""));
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setError("");
    const data = new FormData(form);
    const request = PlannerUi.buildPlannerRequest({
      region: data.get("region"), availableMinutes: data.get("availableMinutes"), budgetTRY: data.get("budgetTRY"),
      interests: selectedInterests(), walkingPreference: data.get("walkingPreference"), plannedStartTime: data.get("plannedStartTime"),
      weather: document.querySelector("#weather").value, startLat: document.querySelector("#startLat").value,
      startLng: document.querySelector("#startLng").value, selectedActivities: selectedActivities(),
    });
    if (!request.region || !(request.availableMinutes > 0)) return setError("Bölge ve pozitif süre gerekli.");
    if (request.budgetTRY !== undefined && !(request.budgetTRY >= 0)) return setError("Bütçe negatif olamaz.");
    if (button.disabled || interpretButton.disabled) return;
    invalidate();
    const token = version;
    button.disabled = true;
    button.textContent = "Plan hazırlanıyor…";
    try {
      const response = await PlannerClient.planTrip(request);
      if (token !== version) return;
      renderResult(response);
      for (const a of request.selectedActivities) {
        if (!response.itinerary.some(stop=>stop.activityId===a.activityId && stop.placeId===a.placeId))
          result.innerHTML += '<p class="warnings">Seçilen aktivite rotaya alınamadı. Süre, bütçe ve uygunluğu kontrol edin. '+escapeHtml(a.activityId)+'</p>';
      }
    } catch (error) {
      if (token !== version) return;
      retry.hidden=false;
      retry.onclick=()=>form.requestSubmit();
      setError(error.code === "UNKNOWN_ACTIVITY" ? "Seçilen aktivite artık mevcut değil." : "Plan alınamadı. Bağlantınızı kontrol edip tekrar deneyin.");
    } finally {
      button.disabled = false;
      button.textContent = "Onayla ve plan oluştur";
    }
  });

  interpretButton.addEventListener("click", async () => {
    setError("");
    if (button.disabled || interpretButton.disabled) return;
    invalidate(); const token = version;
    if (!plannerText.value.trim()) {
      setInterpretFeedback("<p>Lütfen gezi isteğinizi yazın.</p>");
      return;
    }
    interpretButton.disabled = true;
    interpretButton.textContent = "Yorumlanıyor…";
    try {
      const parsed = await PlannerClient.interpretPlannerText(plannerText.value, startLocationFromForm());
      if (version === token) await applyInterpretation(parsed);
    } catch (error) {
      if (token !== version) return;
      retry.hidden=false; retry.onclick=()=>interpretButton.click();
      setInterpretFeedback("<p>İstek yorumlanamadı. Tekrar deneyin.</p>");
    } finally {
      interpretButton.disabled = false;
      interpretButton.textContent = "Metni Yorumla";
    }
  });

  regionSelect.addEventListener("change", loadActivities);
  renderInterests();
  loadRegions().catch((error) => setError(error.message));
}());
