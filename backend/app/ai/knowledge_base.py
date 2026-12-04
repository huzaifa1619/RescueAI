from app.ai.facts import Fact, Rule, fact


def rule(number: int, name: str, category: str, conditions: tuple[Fact, ...], conclusion: Fact, text: str) -> Rule:
    return Rule(id=f"R{number:02}", name=name, category=category, antecedents=conditions,
                consequent=conclusion, explanation=text)


V, H, A, Z, R, N, G = "?victim", "?hospital", "?vehicle", "?zone", "?road", "?node", "?region"
waiting = fact("status", V, "waiting")
danger = fact("environmental_danger", V)
beds = fact("has_available_beds", H)
accepts = fact("hospital_accepts_rescues", H, "yes")

RULES = (
    rule(1, "Immediate medical need", "Medical", (fact("severity", V, "critical"), waiting),
         fact("immediate_medical_need", V), "A waiting victim with critical injuries needs immediate medical care."),
    rule(2, "Urgent medical need", "Medical", (fact("severity", V, "moderate"), waiting),
         fact("urgent_medical_need", V), "A waiting victim with moderate injuries needs urgent medical care."),
    rule(3, "Routine medical need", "Medical", (fact("severity", V, "minor"), waiting),
         fact("routine_medical_need", V), "A waiting victim with minor injuries needs routine medical care."),
    rule(4, "Exposure to fire", "Hazard", (waiting, fact("inside_zone", V, Z), fact("zone_type", Z, "fire")),
         danger, "The victim's ground position is inside an active fire zone."),
    rule(5, "Exposure to flooding", "Hazard", (waiting, fact("on_flooded_road", V, R)),
         danger, "The victim's ground position lies within a mapped flooded road corridor."),
    rule(6, "Severe earthquake exposure", "Hazard",
         (waiting, fact("inside_zone", V, Z), fact("zone_type", Z, "earthquake"), fact("zone_intensity", Z, "high")),
         danger, "The victim is within a high-intensity earthquake zone."),
    rule(7, "Immediate rescue priority", "Priority", (fact("immediate_medical_need", V),),
         fact("priority_candidate", V, "P1"), "Immediate medical need qualifies for P1."),
    rule(8, "Medium rescue priority", "Priority", (fact("urgent_medical_need", V),),
         fact("priority_candidate", V, "P3"), "Urgent medical need qualifies for P3 before other applicable rules."),
    rule(9, "Low rescue priority", "Priority", (fact("routine_medical_need", V),),
         fact("priority_candidate", V, "P4"), "Routine medical need qualifies for P4 before other applicable rules."),
    rule(10, "Escalate environmental danger", "Priority", (waiting, danger),
         fact("priority_candidate", V, "P2"), "A waiting victim in environmental danger qualifies for at least P2."),
    rule(11, "Compound critical risk", "Priority", (fact("immediate_medical_need", V), danger),
         fact("compounded_risk", V), "Immediate medical need and environmental danger are both present."),
    rule(12, "Closed hospital", "Hospital", (fact("hospital_status", H, "closed"),),
         fact("hospital_ineligible", H), "A closed hospital cannot receive rescues."),
    rule(13, "No effective beds", "Hospital", (fact("available_beds", H, 0),),
         fact("hospital_ineligible", H), "The hospital has zero effective beds available."),
    rule(14, "Hospital declines rescues", "Hospital", (fact("hospital_accepts_rescues", H, "no"),),
         fact("hospital_ineligible", H), "The scenario marks this hospital as unable to accept rescues."),
    rule(15, "Operational receiving hospital", "Hospital", (fact("hospital_status", H, "operational"), accepts, beds),
         fact("hospital_eligible", H), "The operational hospital accepts rescues and has effective beds."),
    rule(16, "Limited receiving hospital", "Hospital", (fact("hospital_status", H, "limited"), accepts, beds),
         fact("hospital_eligible_limited", H), "The affected hospital can receive rescues within its reduced effective capacity."),
    rule(17, "Available ambulance", "Vehicle", (fact("vehicle_status", A, "available"),),
         fact("dispatch_candidate", A), "The ambulance is available for future dispatch planning."),
    rule(18, "Unavailable ambulance", "Vehicle", (fact("vehicle_status", A, "unavailable"),),
         fact("dispatch_unavailable", A), "The ambulance is unavailable in this scenario."),
    rule(19, "Victim in disconnected region", "Accessibility",
         (waiting, fact("located_at", V, N), fact("node_region", N, G), fact("isolated_region", G)),
         fact("accessibility_warning", V), "The victim's access node is disconnected from the main road component."),
    rule(20, "Hospital in disconnected region", "Accessibility",
         (fact("located_at", H, N), fact("hospital_status", H, "?status"), fact("node_region", N, G), fact("isolated_region", G)),
         fact("accessibility_warning", H), "The hospital's access node is disconnected from the main road component."),
)
