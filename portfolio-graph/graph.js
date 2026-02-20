// ============================================================
//  GRAPH ENGINE — Neural Portfolio (D3 v7)
// ============================================================

(function () {
    "use strict";

    // ── State ──────────────────────────────────────────────────
    let showLabels = true;
    let activeFilter = null; // category string or null
    let activeNode = null;
    let simulation;
    let nodes, links;
    let nodeEls, linkEls, labelEls;

    // ── Build graph data ────────────────────────────────────────
    function buildGraph() {
        const { projects, categories } = PORTFOLIO_DATA;

        // Collect all unique tags
        const tagSet = new Set();
        projects.forEach((p) => p.tags.forEach((t) => tagSet.add(t)));

        // Nodes: projects + tags
        const projectNodes = projects.map((p) => ({
            ...p,
            nodeType: "project",
            id: p.id,
            radius: p.featured ? 28 : 20,
            color: categories[p.category]?.color || "#888",
        }));

        const tagNodes = [...tagSet].map((t) => ({
            id: `tag-${t}`,
            label: t,
            nodeType: "tag",
            radius: 10,
            color: "#4b5563",
        }));

        const allNodes = [...projectNodes, ...tagNodes];

        // Edges: project → its tags
        const allLinks = [];
        projects.forEach((p) => {
            p.tags.forEach((t) => {
                allLinks.push({
                    source: p.id,
                    target: `tag-${t}`,
                    tagName: t,
                });
            });
        });

        return { nodes: allNodes, links: allLinks };
    }

    // ── Helpers ─────────────────────────────────────────────────
    function getVisibleNodes() {
        if (!activeFilter) return nodes;
        return nodes.filter(
            (n) => n.nodeType === "tag" || n.category === activeFilter
        );
    }

    function getVisibleLinks() {
        const visibleIds = new Set(getVisibleNodes().map((n) => n.id));
        return links.filter(
            (l) =>
                visibleIds.has(l.source.id || l.source) &&
                visibleIds.has(l.target.id || l.target)
        );
    }

    // ── Legend ──────────────────────────────────────────────────
    function buildLegend() {
        const { categories } = PORTFOLIO_DATA;
        const legend = document.getElementById("legend");
        legend.innerHTML = "";

        const allPill = document.createElement("button");
        allPill.className = "pill active";
        allPill.dataset.cat = "";
        allPill.innerHTML = `<span class="pill-dot" style="background:#6366f1"></span>Todos`;
        legend.appendChild(allPill);

        Object.entries(categories).forEach(([name, meta]) => {
            const pill = document.createElement("button");
            pill.className = "pill";
            pill.dataset.cat = name;
            pill.innerHTML = `<span class="pill-dot" style="background:${meta.color}"></span>${name}`;
            legend.appendChild(pill);
        });

        legend.addEventListener("click", (e) => {
            const pill = e.target.closest(".pill");
            if (!pill) return;
            legend.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
            pill.classList.add("active");
            activeFilter = pill.dataset.cat || null;
            updateVisibility();
        });
    }

    // ── Stats bar ───────────────────────────────────────────────
    function updateStats() {
        const vn = getVisibleNodes().filter((n) => n.nodeType === "project").length;
        const vt = getVisibleNodes().filter((n) => n.nodeType === "tag").length;
        document.getElementById("stats-projects").textContent = `${vn} proyectos`;
        document.getElementById("stats-tags").textContent = `${vt} etiquetas`;
    }

    // ── Main render ─────────────────────────────────────────────
    function init() {
        const { nodes: n, links: l } = buildGraph();
        nodes = n;
        links = l;

        buildLegend();

        const container = document.getElementById("graph-container");
        const svg = d3.select("#graph");
        const W = container.clientWidth;
        const H = container.clientHeight;

        svg.attr("width", W).attr("height", H);

        // Zoom behaviour
        const g = svg.append("g").attr("class", "graph-root");
        const zoom = d3
            .zoom()
            .scaleExtent([0.2, 4])
            .on("zoom", (e) => g.attr("transform", e.transform));
        svg.call(zoom);

        // Arrow marker for links
        svg
            .append("defs")
            .append("marker")
            .attr("id", "arrow")
            .attr("viewBox", "0 -5 10 10")
            .attr("refX", 20)
            .attr("refY", 0)
            .attr("markerWidth", 6)
            .attr("markerHeight", 6)
            .attr("orient", "auto")
            .append("path")
            .attr("d", "M0,-5L10,0L0,5")
            .attr("fill", "#374151");

        // Simulation
        simulation = d3
            .forceSimulation(nodes)
            .force(
                "link",
                d3
                    .forceLink(links)
                    .id((d) => d.id)
                    .distance((d) => {
                        const src = d.source;
                        return src.nodeType === "project" ? 120 : 60;
                    })
                    .strength(0.4)
            )
            .force("charge", d3.forceManyBody().strength(-280))
            .force("center", d3.forceCenter(W / 2, H / 2))
            .force("collision", d3.forceCollide().radius((d) => d.radius + 14))
            .alphaDecay(0.02);

        // Link lines
        linkEls = g
            .append("g")
            .attr("class", "links")
            .selectAll("line")
            .data(links)
            .join("line")
            .attr("class", "link-line");

        // Node groups
        nodeEls = g
            .append("g")
            .attr("class", "nodes")
            .selectAll("g")
            .data(nodes)
            .join("g")
            .attr("class", (d) => `node node-${d.nodeType}`)
            .attr("data-id", (d) => d.id)
            .call(
                d3
                    .drag()
                    .on("start", dragStart)
                    .on("drag", dragged)
                    .on("end", dragEnd)
            )
            .on("click", onNodeClick)
            .on("mouseenter", onNodeEnter)
            .on("mouseleave", onNodeLeave);

        // Glow filter
        const defs = svg.select("defs");
        const filter = defs.append("filter").attr("id", "glow");
        filter.append("feGaussianBlur").attr("stdDeviation", "6").attr("result", "coloredBlur");
        const feMerge = filter.append("feMerge");
        feMerge.append("feMergeNode").attr("in", "coloredBlur");
        feMerge.append("feMergeNode").attr("in", "SourceGraphic");

        // Project nodes: circle + icon ring
        nodeEls
            .filter((d) => d.nodeType === "project")
            .append("circle")
            .attr("class", "node-circle project-circle")
            .attr("r", (d) => d.radius)
            .attr("fill", (d) => d.color)
            .attr("fill-opacity", 0.18)
            .attr("stroke", (d) => d.color)
            .attr("stroke-width", (d) => (d.featured ? 2.5 : 1.5));

        nodeEls
            .filter((d) => d.nodeType === "project")
            .append("circle")
            .attr("class", "node-inner")
            .attr("r", (d) => d.radius - 6)
            .attr("fill", (d) => d.color)
            .attr("fill-opacity", 0.7);

        // Tag nodes: smaller circle
        nodeEls
            .filter((d) => d.nodeType === "tag")
            .append("circle")
            .attr("class", "node-circle tag-circle")
            .attr("r", (d) => d.radius)
            .attr("fill", "#1e293b")
            .attr("stroke", "#475569")
            .attr("stroke-width", 1);

        // Labels
        labelEls = g
            .append("g")
            .attr("class", "labels")
            .selectAll("text")
            .data(nodes)
            .join("text")
            .attr("class", (d) => `node-label label-${d.nodeType}`)
            .attr("dy", (d) => (d.nodeType === "project" ? d.radius + 14 : d.radius + 11))
            .attr("text-anchor", "middle")
            .text((d) => (d.nodeType === "project" ? d.title : `#${d.label}`));

        // Tick
        simulation.on("tick", tick);

        // Stats
        updateStats();

        // Toolbar buttons
        document.getElementById("toggle-labels").addEventListener("click", () => {
            showLabels = !showLabels;
            labelEls.classed("hidden-label", !showLabels);
        });

        document.getElementById("reset-btn").addEventListener("click", () => {
            svg.transition().duration(600).call(zoom.transform, d3.zoomIdentity);
            closeSidebar();
        });

        // Search
        document.getElementById("search").addEventListener("input", (e) => {
            const q = e.target.value.toLowerCase().trim();
            nodeEls.classed("dimmed", (d) => {
                if (!q) return false;
                if (d.nodeType === "project") {
                    return !(
                        d.title.toLowerCase().includes(q) ||
                        d.tags.some((t) => t.includes(q)) ||
                        d.category.toLowerCase().includes(q)
                    );
                }
                return !d.label.toLowerCase().includes(q);
            });
            linkEls.classed("dimmed", (d) => {
                if (!q) return false;
                const src = d.source;
                return !(
                    src.title?.toLowerCase().includes(q) ||
                    src.tags?.some((t) => t.includes(q))
                );
            });
        });

        // Resize
        window.addEventListener("resize", () => {
            const W2 = container.clientWidth;
            const H2 = container.clientHeight;
            svg.attr("width", W2).attr("height", H2);
            simulation.force("center", d3.forceCenter(W2 / 2, H2 / 2)).alpha(0.3).restart();
        });
    }

    // ── Tick ────────────────────────────────────────────────────
    function tick() {
        linkEls
            .attr("x1", (d) => d.source.x)
            .attr("y1", (d) => d.source.y)
            .attr("x2", (d) => d.target.x)
            .attr("y2", (d) => d.target.y);

        nodeEls.attr("transform", (d) => `translate(${d.x},${d.y})`);
        labelEls.attr("x", (d) => d.x).attr("y", (d) => d.y);
    }

    // ── Drag ────────────────────────────────────────────────────
    function dragStart(event, d) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
    }
    function dragged(event, d) {
        d.fx = event.x;
        d.fy = event.y;
    }
    function dragEnd(event, d) {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
    }

    // ── Hover tooltip ───────────────────────────────────────────
    const tooltip = document.getElementById("tooltip");

    function onNodeEnter(event, d) {
        if (d.nodeType !== "project") return;
        tooltip.innerHTML = `
      <div class="tt-cat" style="color:${d.color}">${d.category}</div>
      <div class="tt-title">${d.title}</div>
      <div class="tt-tags">${d.tags.map((t) => `#${t}`).join(" ")}</div>
    `;
        tooltip.classList.remove("hidden");
        moveTip(event);

        // Highlight connected
        const connectedIds = new Set([d.id]);
        links.forEach((l) => {
            if ((l.source.id || l.source) === d.id) connectedIds.add(l.target.id || l.target);
            if ((l.target.id || l.target) === d.id) connectedIds.add(l.source.id || l.source);
        });
        nodeEls.classed("dimmed", (n) => !connectedIds.has(n.id));
        linkEls.classed("dimmed", (l) => {
            return (
                (l.source.id || l.source) !== d.id && (l.target.id || l.target) !== d.id
            );
        });
    }

    function onNodeLeave(event, d) {
        tooltip.classList.add("hidden");
        // Remove dims only if no search active
        const q = document.getElementById("search").value.trim();
        if (!q) {
            nodeEls.classed("dimmed", false);
            linkEls.classed("dimmed", false);
        }
    }

    function moveTip(event) {
        tooltip.style.left = event.pageX + 18 + "px";
        tooltip.style.top = event.pageY - 10 + "px";
    }

    document.addEventListener("mousemove", (e) => {
        if (!tooltip.classList.contains("hidden")) moveTip(e);
    });

    // ── Click → Sidebar ─────────────────────────────────────────
    function onNodeClick(event, d) {
        event.stopPropagation();
        if (d.nodeType === "tag") {
            // Filter by tag: dim everything not connected
            return;
        }
        openSidebar(d);
        activeNode = d.id;
        nodeEls.classed("active-node", (n) => n.id === d.id);
    }

    document.getElementById("graph").addEventListener("click", () => {
        closeSidebar();
        nodeEls.classed("active-node", false);
    });

    // ── Readymag-aware navigation ─────────────────────────────
    // Tries to break out of the iframe so Readymag navigates to the URL.
    // Falls back to a new tab if the browser blocks top-level access (CSP/sandbox).
    function navigateToProject(url) {
        if (!url || url === '#') return;
        try {
            // Test cross-origin access — throws SecurityError if sandboxed
            const canTop = window.top !== window.self;
            if (canTop) {
                window.top.location.href = url;
            } else {
                window.location.href = url;
            }
        } catch (e) {
            // Readymag (or browser) blocked top-level navigation → open new tab
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    }

    function openSidebar(d) {
        const sb = document.getElementById("sidebar");
        const content = document.getElementById("sidebar-content");
        const { categories } = PORTFOLIO_DATA;
        const catColor = categories[d.category]?.color || "#888";

        content.innerHTML = `
      <div class="sb-img-wrap">
        <img src="${d.thumbnail}" alt="${d.title}" loading="lazy" />
        <div class="sb-img-overlay"></div>
        <span class="sb-cat-badge" style="background:${catColor}22;color:${catColor};border-color:${catColor}44">${d.category}</span>
      </div>
      <div class="sb-body">
        <div class="sb-year">${d.year}</div>
        <h2 class="sb-title">${d.title}</h2>
        <p class="sb-desc">${d.description}</p>
        <div class="sb-tags">
          ${d.tags.map((t) => `<span class="sb-tag">#${t}</span>`).join("")}
        </div>
        <button class="sb-cta" data-link="${d.link}" id="sb-cta-btn">
      Ver proyecto <span>→</span>
    </button>
        <div class="sb-related">
          <div class="sb-related-title">Proyectos relacionados</div>
          <div class="sb-related-list" id="related-list"></div>
        </div>
      </div>
    `;

        // Related projects by shared tags
        const related = PORTFOLIO_DATA.projects.filter(
            (p) => p.id !== d.id && p.tags.some((t) => d.tags.includes(t))
        );
        // Wire up CTA button with smart navigation
        const ctaBtn = content.querySelector('#sb-cta-btn');
        if (ctaBtn) {
            ctaBtn.addEventListener('click', () => navigateToProject(ctaBtn.dataset.link));
        }

        const relList = content.querySelector("#related-list");
        related.slice(0, 4).forEach((p) => {
            const catCol = categories[p.category]?.color || "#888";
            const el = document.createElement("div");
            el.className = "rel-item";
            el.innerHTML = `
        <div class="rel-dot" style="background:${catCol}"></div>
        <div>
          <div class="rel-name">${p.title}</div>
          <div class="rel-cat" style="color:${catCol}">${p.category}</div>
        </div>
      `;
            el.addEventListener("click", () => {
                const node = nodes.find((n) => n.id === p.id);
                if (node) openSidebar(node);
            });
            relList.appendChild(el);
        });

        sb.classList.remove("collapsed");
    }

    function closeSidebar() {
        document.getElementById("sidebar").classList.add("collapsed");
        activeNode = null;
    }

    document.getElementById("close-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        closeSidebar();
        nodeEls?.classed("active-node", false);
    });

    // ── Visibility filter ────────────────────────────────────────
    function updateVisibility() {
        const visibleIds = new Set(getVisibleNodes().map((n) => n.id));
        nodeEls
            .transition()
            .duration(400)
            .attr("opacity", (d) => (visibleIds.has(d.id) ? 1 : 0.08));
        linkEls
            .transition()
            .duration(400)
            .attr("opacity", (d) => {
                const sid = d.source.id || d.source;
                const tid = d.target.id || d.target;
                return visibleIds.has(sid) && visibleIds.has(tid) ? 1 : 0.04;
            });
        updateStats();
    }

    // ── Boot ─────────────────────────────────────────────────────
    window.addEventListener("DOMContentLoaded", init);
})();
