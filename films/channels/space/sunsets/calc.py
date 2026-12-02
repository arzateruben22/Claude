import math
print("== OO sunsets: Sun width and light vs Earth (mean distance, AU)")
D={"Mercury":0.387,"Venus":0.723,"Mars":1.524,"Jupiter/Europa":5.203,"Saturn/Titan":9.537,"Uranus":19.19,"Neptune/Triton":30.07,"Pluto":39.48}
for k,d in D.items(): print(f"{k:16s} width {1/d:5.2f}x  light {1/d**2:7.4f} ({1/d**2*100:.2f}%, 1/{d*d:.0f})  vs full Moon {400000/d**2:,.0f}x brighter")
J=2*math.degrees(math.atan(71492/671034)); print(f"Jupiter from Europa {J:.1f} deg = {J/0.52:.0f} full Moons wide")
v=2*math.pi*671034/(3.551*86400); print(f"Europa eclipse ~ {142984/v/3600:.1f} h (Jupiter's diameter / Europa's orbital speed {v:.1f} km/s), every 3.55 days")
print("== PL elevator")
R=3959.0; GM=398600.4418; Rkm=6378.137; w=7.2921159e-5; MPH=2236.936
eq=w*Rkm*MPH; print(f"equator speed {eq:,.0f} mph")
for h in [1,7,12,62,250,22236]:
  r=(R+h)*1.609344; car=w*r*MPH; need=math.sqrt(GM/r)*MPH; wt=(R/(R+h))**2*100; hz=math.sqrt(2*R*h+h*h)
  print(f"h={h:>6} mi  weight {wt:5.1f}%  car sideways {car:6,.0f} mph  needed to stay up {need:7,.0f} mph  horizon {hz:6,.0f} mi")
print(f"climb to 22,236 mi at 200 mph: {22236/200:.0f} h = {22236/200/24:.1f} days")
rg=(GM/w**2)**(1/3); print(f"geostationary radius {rg:,.0f} km -> height {(rg-Rkm):,.0f} km = {(rg-Rkm)/1.609344:,.0f} mi")
