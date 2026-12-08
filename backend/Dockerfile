# Build
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -B -q dependency:go-offline
COPY src src
RUN ./mvnw -B -q package -DskipTests

# Execução: JRE, usuário sem privilégios
FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 ponto
WORKDIR /app
COPY --from=build /app/target/ponto-backend-*.jar app.jar
USER ponto
EXPOSE 8080
ENV JAVA_OPTS="-XX:MaxRAMPercentage=60 -Duser.timezone=UTC"
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
