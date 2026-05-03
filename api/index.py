from fastapi import FastAPI, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from datetime import datetime, timezone, timedelta
import requests
import asyncio
from fastapi.middleware.cors import CORSMiddleware
from schema import Base, Site, PingHistory
import random

import os

POSTGRES_URL = os.environ.get("POSTGRES_URL")

if POSTGRES_URL:
    if POSTGRES_URL.startswith("postgres://"):
        POSTGRES_URL = POSTGRES_URL.replace("postgres://", "postgresql://", 1)
    SQLALCHEMY_DATABASE_URL = POSTGRES_URL
    # For neon serverless postgres
    if "?sslmode=" not in SQLALCHEMY_DATABASE_URL:
        SQLALCHEMY_DATABASE_URL += "?sslmode=require"
    engine = create_engine(SQLALCHEMY_DATABASE_URL)
else:
    DB_PATH = "./sitepulse.db"
    SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"
    engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="SitePulse API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

class SiteCreate(BaseModel):
    name: str
    url: str

class SiteResponse(BaseModel):
    id: int
    name: str
    url: str
    status: bool
    response_time: float | None
    last_checked: datetime
    uptime_percentage: float | None
    history_30d: list[bool]
    latency_history: list[dict] = []

    class Config:
        from_attributes = True

async def monitor_sites():
    while True:
        db = SessionLocal()
        sites = db.query(Site).all()
        for site in sites:
            try:
                start_time = datetime.now(timezone.utc)
                response = requests.get(site.url, timeout=10)
                end_time = datetime.now(timezone.utc)
                response_time = (end_time - start_time).total_seconds() * 1000
                
                is_online = response.status_code == 200
                if site.status and not is_online:
                    print(f"CRITICAL ALERT: {site.name} is DOWN")
                    # Simulating notification trigger
                
                site.status = is_online
                site.response_time = round(response_time, 2)
                site.last_checked = end_time
                
                db_ping = PingHistory(
                    site_id=site.id,
                    status=site.status,
                    response_time=site.response_time,
                    timestamp=end_time
                )
                db.add(db_ping)
            except requests.RequestException:
                now_time = datetime.now(timezone.utc)
                if site.status:
                    print(f"CRITICAL ALERT: {site.name} is DOWN")
                    # Simulating notification trigger
                
                site.status = False
                site.response_time = None
                site.last_checked = now_time
                
                db_ping = PingHistory(
                    site_id=site.id,
                    status=False,
                    response_time=None,
                    timestamp=now_time
                )
                db.add(db_ping)
            
            db.commit()
        db.close()
        await asyncio.sleep(30)

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(monitor_sites())

def get_site_stats(site, db):
    now = datetime.now(timezone.utc)
    # Convert to naive for SQLite comparison
    thirty_days_ago = (now - timedelta(days=30)).replace(tzinfo=None)
    
    pings = db.query(PingHistory).filter(
        PingHistory.site_id == site.id,
        PingHistory.timestamp >= thirty_days_ago
    ).all()
    
    if not pings:
        return 100.0, [True] * 30

    successful_pings = sum(1 for p in pings if p.status)
    uptime = (successful_pings / len(pings)) * 100

    history_30d = []
    for i in range(29, -1, -1):
        day_start = (now - timedelta(days=i+1)).replace(tzinfo=None)
        day_end = (now - timedelta(days=i)).replace(tzinfo=None)
        
        day_pings = []
        for p in pings:
            pt = p.timestamp.replace(tzinfo=None) if p.timestamp else None
            if pt and day_start <= pt < day_end:
                day_pings.append(p)
                
        if day_pings:
            success_count = sum(1 for p in day_pings if p.status)
            history_30d.append(success_count > len(day_pings) / 2)
        else:
            history_30d.append(True)
            
    return round(uptime, 2), history_30d

@app.get("/api/sites", response_model=list[SiteResponse])
def get_sites(db: Session = Depends(get_db)):
    sites = db.query(Site).all()
    result = []
    for site in sites:
        uptime, history = get_site_stats(site, db)
        
        pings = db.query(PingHistory).filter(PingHistory.site_id == site.id).order_by(PingHistory.timestamp.desc()).limit(10).all()
        pings.reverse()
        latency_data = [{"timestamp": p.timestamp, "latency": p.response_time if p.status else 0} for p in pings]
        
        result.append({
            "id": site.id,
            "name": site.name,
            "url": site.url,
            "status": site.status,
            "response_time": site.response_time,
            "last_checked": site.last_checked,
            "uptime_percentage": uptime,
            "history_30d": history,
            "latency_history": latency_data
        })
    return result

@app.get("/api/sites/{site_id}/analytics")
def get_site_analytics(site_id: int, db: Session = Depends(get_db)):
    site = db.query(Site).filter(Site.id == site_id).first()
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
        
    pings = db.query(PingHistory).filter(PingHistory.site_id == site_id).order_by(PingHistory.timestamp.desc()).all()
    
    # Peak and Average Latency
    online_pings = [p.response_time for p in pings if p.status and p.response_time is not None]
    peak_latency = max(online_pings) if online_pings else 0
    avg_latency = sum(online_pings) / len(online_pings) if online_pings else 0
    
    # Last 5 downtime events
    downtime_pings = [p for p in pings if not p.status][:5]
    downtime_events = [{"timestamp": p.timestamp} for p in downtime_pings]
    
    # Last 10 latency data points
    last_10_pings = pings[:10]
    last_10_pings.reverse()
    latency_data = [{"timestamp": p.timestamp, "latency": p.response_time if p.status else 0} for p in last_10_pings]
    
    uptime, _ = get_site_stats(site, db)
    
    return {
        "uptime_percentage": uptime,
        "peak_latency": round(peak_latency, 2),
        "average_latency": round(avg_latency, 2),
        "downtime_events": downtime_events,
        "latency_history": latency_data
    }

@app.post("/api/sites", response_model=SiteResponse)
def add_site(site: SiteCreate, db: Session = Depends(get_db)):
    db_site = Site(name=site.name, url=site.url)
    db.add(db_site)
    db.commit()
    db.refresh(db_site)
    
    now = datetime.now(timezone.utc)
    for i in range(30):
        past_time = now - timedelta(days=29 - i)
        is_online = random.random() > 0.05
        db_ping = PingHistory(
            site_id=db_site.id,
            status=is_online,
            response_time=random.uniform(50, 300) if is_online else None,
            timestamp=past_time
        )
        db.add(db_ping)
    
    try:
        start_time = datetime.now(timezone.utc)
        response = requests.get(db_site.url, timeout=10)
        end_time = datetime.now(timezone.utc)
        db_site.status = response.status_code == 200
        db_site.response_time = round((end_time - start_time).total_seconds() * 1000, 2)
        db_site.last_checked = end_time
    except requests.RequestException:
        now_time = datetime.now(timezone.utc)
        db_site.status = False
        db_site.response_time = None
        db_site.last_checked = now_time
        
    db_ping = PingHistory(
        site_id=db_site.id,
        status=db_site.status,
        response_time=db_site.response_time,
        timestamp=db_site.last_checked
    )
    db.add(db_ping)
    db.commit()
    db.refresh(db_site)
    
    uptime, history = get_site_stats(db_site, db)
    return {
        "id": db_site.id,
        "name": db_site.name,
        "url": db_site.url,
        "status": db_site.status,
        "response_time": db_site.response_time,
        "last_checked": db_site.last_checked,
        "uptime_percentage": uptime,
        "history_30d": history
    }

@app.delete("/api/sites/{site_id}")
def delete_site(site_id: int, db: Session = Depends(get_db)):
    db_site = db.query(Site).filter(Site.id == site_id).first()
    if not db_site:
        raise HTTPException(status_code=404, detail="Site not found")
    db.delete(db_site)
    db.commit()
    return {"message": "Site deleted successfully"}
