from celery import Celery

from app.core.config import get_settings

celery = Celery("observatory", broker=get_settings().redis_url, include=["app.workers.tasks"])
celery.conf.update(
    task_ignore_result=True,
    task_acks_late=True,
    broker_connection_retry_on_startup=True,
    # fail fast when Redis is down, so the API can save the trace itself
    broker_transport_options={"socket_connect_timeout": 2, "socket_timeout": 5},
)
