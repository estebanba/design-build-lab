"""Structural checks for shelves and their brackets. Hand-calculation level, not a design code proof.

Units: N, mm, N/mm2. Loads in kg/m are converted with g = 9.81.

shelf_on_brackets: the shelf as a continuous beam over its brackets (with overhangs), solved with
  beam finite elements. Returns sag between brackets after creep, and the load on each bracket.
flat_bar_bracket: an L-bracket of flat bar bent on the flat, upstand fixed to the wall by one anchor
  above the shelf ("legs up"). Returns steel stress, droop at the shelf front, anchor and wall forces.
"""

from dataclasses import dataclass

import numpy as np

from .model import FlatBar, Sheet

G = 9.81


@dataclass
class ShelfResult:
    load_kg_per_m: float
    spans: list[float]
    sag_short_mm: float            # elastic, at loading
    sag_long_mm: float             # after creep: x (1 + k_def)
    sag_limit_mm: float            # longest span / 600, where a shelf starts to look bent
    reactions_n: list[float]       # per bracket, characteristic
    ok: bool


def shelf_on_brackets(sheet: Sheet, length: float, depth: float, supports: list[float],
                      load_kg_per_m: float, self_weight: bool = True, mesh: float = 5.0) -> ShelfResult:
    """Continuous beam of `length` on point supports at `supports` (mm from the left end)."""
    E = sheet.e_modulus
    I = depth * sheet.thickness ** 3 / 12
    w = load_kg_per_m * G / 1000                                          # N/mm
    if self_weight:
        w += sheet.density * 1e-9 * depth * sheet.thickness * G          # N/mm

    xs = sorted(set(np.linspace(0, length, int(length // mesh) + 1).round(3)) | set(supports))
    xs = np.array(xs)
    n = len(xs)
    K = np.zeros((2 * n, 2 * n))
    F = np.zeros(2 * n)
    for i in range(n - 1):
        L = xs[i + 1] - xs[i]
        k = E * I / L ** 3 * np.array([[12, 6 * L, -12, 6 * L],
                                       [6 * L, 4 * L * L, -6 * L, 2 * L * L],
                                       [-12, -6 * L, 12, -6 * L],
                                       [6 * L, 2 * L * L, -6 * L, 4 * L * L]])
        dofs = [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3]
        K[np.ix_(dofs, dofs)] += k
        F[dofs] += -w * np.array([L / 2, L * L / 12, L / 2, -L * L / 12])   # downward load
    fixed = [2 * int(np.argmin(abs(xs - s))) for s in supports]
    free = [d for d in range(2 * n) if d not in fixed]
    u = np.zeros(2 * n)
    u[free] = np.linalg.solve(K[np.ix_(free, free)], F[free])
    reactions = (K @ u - F)[fixed]
    sag = -u[0::2]                                                        # positive down

    # sag between brackets matters (relative to the brackets); the overhangs tip up or down a little
    inner = (xs >= min(supports)) & (xs <= max(supports))
    sag_short = float(sag[inner].max())
    spans = [round(b - a, 1) for a, b in zip(sorted(supports), sorted(supports)[1:])]
    limit = max(spans) / 600
    long = sag_short * (1 + sheet.k_def)
    return ShelfResult(load_kg_per_m, spans, round(sag_short, 2), round(long, 2), round(limit, 2),
                       [round(float(r), 1) for r in reactions], long <= limit)


@dataclass
class BracketResult:
    load_n: float                  # characteristic load on the bracket
    moment_nmm: float
    stress_design: float           # N/mm2, at 1.5 x load
    stress_limit: float            # fy
    droop_front_mm: float          # characteristic, at the shelf's front edge
    anchor_tension_n: float
    anchor_shear_n: float
    wall_pressure: float           # N/mm2 at the bracket's foot on the gypsum board
    ok: bool


def flat_bar_bracket(bar: FlatBar, load_n: float, load_at: float, shelf_front: float,
                     anchor_lever: float, foot_contact: float = 10.0,
                     droop_limit: float = 1.5) -> BracketResult:
    """L-bracket of flat bar bent on the flat (bending about its weak axis).

    load_at: distance from the wall to the centroid of the bracket's load (mm);
    anchor_lever: from the arm's underside (the foot, pressing on the wall) up to the anchor (mm);
    foot_contact: how much of the upstand bears on the wall below the bend (mm).
    """
    b, t, E = bar.width, bar.thickness, bar.e_modulus
    I = b * t ** 3 / 12
    W = b * t ** 2 / 6
    M = load_n * load_at
    stress = 1.5 * M / W
    # arm as a cantilever from the upstand, point load at load_at; then rigid to the shelf front
    d_arm = load_n * load_at ** 3 / (3 * E * I)
    slope = load_n * load_at ** 2 / (2 * E * I)
    # upstand between foot and anchor, end moment M: rotation at the foot M*s/(3EI)
    rot_leg = M * anchor_lever / (3 * E * I)
    droop = d_arm + slope * (shelf_front - load_at) + rot_leg * shelf_front
    tension = M / anchor_lever
    pressure = tension / (b * foot_contact)
    ok = stress <= bar.fy and droop <= droop_limit
    return BracketResult(round(load_n, 1), round(M), round(stress, 1), bar.fy, round(droop, 2),
                         round(tension, 1), round(load_n, 1), round(pressure, 2), ok)


@dataclass
class PanelResult:
    load_n: float
    span: float
    deflection_mm: float           # under the load, short term
    deflection_limit_mm: float     # span / 300
    stress_design: float           # N/mm2, at 1.5 x load
    stress_limit: float            # k_mod x f_m,k / gamma_M
    ok: bool


def panel_point_load(sheet: Sheet, span: float, width: float, load_n: float, f_mk: float = 25.0,
                     k_mod: float = 0.9, gamma_m: float = 1.3, limit_ratio: float = 300,
                     across_grain: bool = False, across_factor: float = 0.35) -> PanelResult:
    """A board simply supported over `span` (mm, along the grain), `width` wide, with a point load at
    mid-span: a person standing or kneeling on a lid. Conservative: the edges along the span are
    taken as unsupported. f_mk: bending strength along the face grain (typical for a 3-layer spruce
    panel, not this maker's data sheet); k_mod short term, service class 1; gamma_M for solid-wood panels.
    across_grain: the span runs across the face grain; a 3-layer panel then has about a third of its
    stiffness and strength along the grain (across_factor, a typical value)."""
    E, t = sheet.e_modulus, sheet.thickness
    if across_grain:
        E, f_mk = E * across_factor, f_mk * across_factor
    I = width * t ** 3 / 12
    W = width * t ** 2 / 6
    M = load_n * span / 4
    defl = load_n * span ** 3 / (48 * E * I)
    stress = 1.5 * M / W
    limit = k_mod * f_mk / gamma_m
    return PanelResult(round(load_n), round(span, 1), round(defl, 2), round(span / limit_ratio, 2),
                       round(stress, 1), round(limit, 1), defl <= span / limit_ratio and stress <= limit)
