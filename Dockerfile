FROM maven:3.10.2-eclipse-temurin-27 AS build
WORKDIR /build
COPY pom.xml ./
COPY src/main ./src/main
RUN mvn --batch-mode --no-transfer-progress -Dmaven.test.skip=true package \
    && cp target/readerflow-*.jar /build/readerflow.jar

FROM eclipse-temurin:25-jre-noble
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=10001:10001 /build/readerflow.jar /app/readerflow.jar
USER 10001:10001
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/readerflow.jar"]
