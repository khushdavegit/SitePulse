from sqlalchemy import Column, Integer, String, Boolean, Float, DateTime, ForeignKey
from sqlalchemy.orm import declarative_base, relationship
from datetime import datetime, timezone

Base = declarative_base()

class Site(Base):
    __tablename__ = "sites"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    url = Column(String, index=True)
    status = Column(Boolean, default=False)
    response_time = Column(Float, nullable=True) # in ms
    last_checked = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    history = relationship("PingHistory", back_populates="site", cascade="all, delete-orphan")

class PingHistory(Base):
    __tablename__ = "ping_history"
    id = Column(Integer, primary_key=True, index=True)
    site_id = Column(Integer, ForeignKey("sites.id"))
    status = Column(Boolean)
    response_time = Column(Float, nullable=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    site = relationship("Site", back_populates="history")
