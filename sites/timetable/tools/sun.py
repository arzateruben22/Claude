import math
LAT,LON,TZ=33.8703,-117.9253,-8     # Fullerton, winter time
def sun(y,mo,d,h):
    """h = local clock hour. Returns azimuth (deg from north, clockwise) and elevation (deg). NOAA formulas."""
    a=(14-mo)//12; yy=y+4800-a; mm=mo+12*a-3
    jd=d+(153*mm+2)//5+365*yy+yy//4-yy//100+yy//400-32045 -0.5 + (h-TZ)/24
    T=(jd-2451545)/36525
    L=(280.46646+T*(36000.76983+T*0.0003032))%360; M=357.52911+T*(35999.05029-0.0001537*T)
    e=0.016708634-T*(0.000042037+0.0000001267*T); r=math.radians
    C=math.sin(r(M))*(1.914602-T*(0.004817+0.000014*T))+math.sin(r(2*M))*(0.019993-0.000101*T)+math.sin(r(3*M))*0.000289
    lam=L+C-0.00569-0.00478*math.sin(r(125.04-1934.136*T))
    eps=23+(26+((21.448-T*(46.815+T*(0.00059-T*0.001813))))/60)/60+0.00256*math.cos(r(125.04-1934.136*T))
    dec=math.asin(math.sin(r(eps))*math.sin(r(lam)))
    v=math.tan(r(eps/2))**2
    eot=4*math.degrees(v*math.sin(2*r(L))-2*e*math.sin(r(M))+4*e*v*math.sin(r(M))*math.cos(2*r(L))-0.5*v*v*math.sin(4*r(L))-1.25*e*e*math.sin(2*r(M)))
    ha=r(((h*60+eot+4*LON-60*TZ)%1440)/4-180)
    la=r(LAT); el=math.asin(math.sin(la)*math.sin(dec)+math.cos(la)*math.cos(dec)*math.cos(ha))
    az=(math.degrees(math.atan2(math.sin(ha),math.cos(ha)*math.sin(la)-math.tan(dec)*math.cos(la)))+180)%360
    return az,math.degrees(el)
if __name__=='__main__':
    for h in (7,8,9,10,10.667,11.83,13,14,15,16,16.75,17): print(h,'az %.1f el %.1f'%sun(2026,12,22,h))
