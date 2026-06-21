-- IRCTC System Database Schema & Seed Data
-- 0. CLEAN START
DROP DATABASE IF EXISTS irctc_system;
CREATE DATABASE irctc_system;
USE irctc_system;

-- ======================================================================
-- 1. TABLE DEFINITIONS (DDL)
-- ======================================================================

CREATE TABLE STATION (
                         station_code VARCHAR(10) PRIMARY KEY,
                         station_name VARCHAR(255) NOT NULL,
                         city VARCHAR(100),
                         zone VARCHAR(50)
);

CREATE TABLE USER (
                      user_id VARCHAR(50) PRIMARY KEY,
                      first_name VARCHAR(100) NOT NULL,
                      last_name VARCHAR(100),
                      age INT CHECK (age >= 18),
                      gender CHAR(1),
                      email VARCHAR(255) UNIQUE NOT NULL,
                      phone VARCHAR(15),
                      password VARCHAR(255) NOT NULL,
                      security_ques TEXT,
                      security_ans TEXT
);

CREATE TABLE TRAIN (
                       train_no INT PRIMARY KEY,
                       train_name VARCHAR(255) NOT NULL,
                       type VARCHAR(50),
                       total_coaches INT,
                       days_of_operation VARCHAR(100),
                       base_fare DECIMAL(10,2) DEFAULT 500.00
);

CREATE TABLE MEAL (
                      meal_id INT AUTO_INCREMENT PRIMARY KEY,
                      meal_name VARCHAR(100) NOT NULL,
                      type_of_meal VARCHAR(50),
                      price DECIMAL(10, 2) NOT NULL
);

CREATE TABLE TICKET (
                        pnr_no VARCHAR(20) PRIMARY KEY,
                        booking_date DATE DEFAULT (CURRENT_DATE),
                        journey_date DATE NOT NULL,
                        total_amount DECIMAL(10, 2),
                        status VARCHAR(20), -- e.g., 'Confirmed', 'WL'
                        no_of_passengers INT,
                        user_id VARCHAR(50),
                        train_no INT,
                        source_station VARCHAR(10),
                        dest_station VARCHAR(10),
                        FOREIGN KEY (user_id) REFERENCES USER(user_id) ON DELETE SET NULL,
                        FOREIGN KEY (train_no) REFERENCES TRAIN(train_no),
                        FOREIGN KEY (source_station) REFERENCES STATION(station_code),
                        FOREIGN KEY (dest_station) REFERENCES STATION(station_code)
);

CREATE TABLE PASSENGER (
                           passenger_id INT AUTO_INCREMENT PRIMARY KEY,
                           pnr_no VARCHAR(20),
                           name VARCHAR(255) NOT NULL,
                           age INT,
                           gender CHAR(1),
                           coach_no VARCHAR(5),
                           seat_no INT,
                           passenger_status VARCHAR(20),
                           berth_choice VARCHAR(20),
                           concession VARCHAR(50) DEFAULT 'General',
                           FOREIGN KEY (pnr_no) REFERENCES TICKET(pnr_no) ON DELETE CASCADE
);

CREATE TABLE PAYMENT (
                         payment_id VARCHAR(50) PRIMARY KEY,
                         payment_mode VARCHAR(50),
                         payment_status VARCHAR(20),
                         amount DECIMAL(10, 2) CHECK (amount > 0),
                         payment_date DATE DEFAULT (CURRENT_DATE),
                         bank_ref_no VARCHAR(100),
                         pnr_no VARCHAR(20),
                         user_id VARCHAR(50),
                         FOREIGN KEY (pnr_no) REFERENCES TICKET(pnr_no),
                         FOREIGN KEY (user_id) REFERENCES USER(user_id)
);

CREATE TABLE TRAIN_STATUS (
                              train_no INT,
                              journey_date DATE,
                              total_seats INT,
                              avail_seats INT,
                              booked_seats INT,
                              waiting_seats INT DEFAULT 0,
                              fare_ac DECIMAL(10, 2),
                              fare_sl DECIMAL(10, 2),
                              PRIMARY KEY (train_no, journey_date),
                              FOREIGN KEY (train_no) REFERENCES TRAIN(train_no)
);

CREATE TABLE CANCEL_LOG (
                            cancel_id VARCHAR(50) PRIMARY KEY,
                            pnr_no VARCHAR(20),
                            cancel_date DATE DEFAULT (CURRENT_DATE),
                            refund_amount DECIMAL(10, 2),
                            user_id VARCHAR(50),
                            FOREIGN KEY (pnr_no) REFERENCES TICKET(pnr_no),
                            FOREIGN KEY (user_id) REFERENCES USER(user_id)
);

CREATE TABLE ORDERS (
                        passenger_id INT,
                        meal_id INT,
                        quantity INT,
                        PRIMARY KEY (passenger_id, meal_id),
                        FOREIGN KEY (passenger_id) REFERENCES PASSENGER(passenger_id),
                        FOREIGN KEY (meal_id) REFERENCES MEAL(meal_id)
);

CREATE TABLE STOPS_AT (
                          train_no INT,
                          station_code VARCHAR(10),
                          arrival_time TIME,
                          departure_time TIME,
                          halt_duration INT,
                          PRIMARY KEY (train_no, station_code),
                          FOREIGN KEY (train_no) REFERENCES TRAIN(train_no),
                          FOREIGN KEY (station_code) REFERENCES STATION(station_code)
);

CREATE TABLE STARTS_FROM (
                             train_no INT PRIMARY KEY,
                             station_code VARCHAR(10),
                             departure_time TIME,
                             FOREIGN KEY (train_no) REFERENCES TRAIN(train_no),
                             FOREIGN KEY (station_code) REFERENCES STATION(station_code)
);

CREATE TABLE REACHES (
                         train_no INT PRIMARY KEY, -- Unique index enforced here
                         station_code VARCHAR(10),
                         arrival_time TIME,
                         journey_day INT DEFAULT 1,
                         FOREIGN KEY (train_no) REFERENCES TRAIN(train_no),
                         FOREIGN KEY (station_code) REFERENCES STATION(station_code)
);

-- ======================================================================
-- 2. BUSINESS LOGIC (TRIGGERS)
-- ======================================================================

DELIMITER //
CREATE TRIGGER after_ticket_insert
    AFTER INSERT ON TICKET
    FOR EACH ROW
BEGIN
    IF NEW.status = 'WL' THEN
    UPDATE TRAIN_STATUS
    SET waiting_seats = waiting_seats + NEW.no_of_passengers
    WHERE train_no = NEW.train_no AND journey_date = NEW.journey_date;
    ELSE
    UPDATE TRAIN_STATUS
    SET booked_seats = booked_seats + NEW.no_of_passengers,
        avail_seats = avail_seats - NEW.no_of_passengers
    WHERE train_no = NEW.train_no AND journey_date = NEW.journey_date;
END IF;
END; //
DELIMITER ;

-- ======================================================================
-- 3. SEED DATA (DML)
-- ======================================================================

-- Stations
INSERT INTO STATION (station_code, station_name, city, zone) VALUES
                                                                 ('NDLS', 'New Delhi', 'Delhi', 'NR'),
                                                                 ('BCT', 'Mumbai Central', 'Mumbai', 'WR'),
                                                                 ('MAS', 'Chennai Central', 'Chennai', 'SR'),
                                                                 ('HWH', 'Howrah Junction', 'Kolkata', 'ER'),
                                                                 ('SBC', 'KSR Bengaluru', 'Bengaluru', 'SWR'),
                                                                 ('PUNE', 'Pune Junction', 'Pune', 'CR'),
                                                                 ('ADI', 'Ahmedabad Junction', 'Ahmedabad', 'WR'),
                                                                 ('JP', 'Jaipur Junction', 'Jaipur', 'NWR'),
                                                                 ('LKO', 'Lucknow Charbagh', 'Lucknow', 'NR'),
                                                                 ('PNBE', 'Patna Junction', 'Patna', 'ECR'),
                                                                 ('BRC', 'Vadodara Junction', 'Vadodara', 'WR'),
                                                                 ('BPL', 'Bhopal Junction', 'Bhopal', 'WCR');

-- Trains
INSERT INTO TRAIN (train_no, train_name, type, total_coaches, days_of_operation, base_fare) VALUES
                                                                                                (12951, 'Mumbai Rajdhani', 'Rajdhani', 20, 'Daily', 2000.00),
                                                                                                (12001, 'Bhopal Shatabdi', 'Superfast', 14, 'Daily', 1200.00),
                                                                                                (12267, 'Mumbai Duronto', 'Duronto', 18, 'Mon, Wed, Fri', 1500.00),
                                                                                                (12627, 'Karnataka Express', 'Superfast', 22, 'Daily', 800.00);

-- Source & Destination Mapping
INSERT INTO STARTS_FROM (train_no, station_code, departure_time) VALUES
                                                                     (12951, 'BCT', '17:00:00'),
                                                                     (12001, 'NDLS', '06:00:00'),
                                                                     (12267, 'BCT', '23:15:00');

INSERT INTO REACHES (train_no, station_code, arrival_time, journey_day) VALUES
                                                                            (12951, 'NDLS', '08:30:00', 2),
                                                                            (12001, 'BPL', '14:05:00', 1),
                                                                            (12267, 'ADI', '05:55:00', 2);

-- Meals
INSERT INTO MEAL (meal_name, type_of_meal, price) VALUES
                                                      ('Veg Deluxe Thali', 'Veg', 150.00),
                                                      ('Chicken Biryani', 'Non-Veg', 220.00),
                                                      ('Paneer Tikka', 'Veg', 180.00);

-- Users
INSERT INTO USER (user_id, first_name, last_name, age, gender, email, phone, password) VALUES
                                                                                           ('sanchit_b', 'Sanchit', 'B', 19, 'M', 'sanchit@bits.edu', '9876543210', 'pass123'),
                                                                                           ('rahul_k', 'Rahul', 'K', 21, 'M', 'rahul@gmail.com', '9123456789', 'rahul99');

-- Train Availability
INSERT INTO TRAIN_STATUS (train_no, journey_date, total_seats, avail_seats, booked_seats, fare_ac, fare_sl) VALUES
                                                                                                                (12951, '2026-03-10', 500, 500, 0, 2200.00, 800.00),
                                                                                                                (12001, '2026-03-12', 300, 300, 0, 1500.00, 600.00);

-- Tickets (This will trigger the TRAIN_STATUS update)
INSERT INTO TICKET (pnr_no, journey_date, total_amount, status, no_of_passengers, user_id, train_no, source_station, dest_station) VALUES
                                                                                                                                       ('PNR001', '2026-03-10', 4500.00, 'Confirmed', 2, 'sanchit_b', 12951, 'BCT', 'NDLS'),
                                                                                                                                       ('PNR002', '2026-03-12', 1200.00, 'Confirmed', 1, 'rahul_k', 12001, 'NDLS', 'BPL');

-- Passengers
INSERT INTO PASSENGER (pnr_no, name, age, gender, coach_no, seat_no, passenger_status, concession) VALUES
                                                                                                       ('PNR001', 'Sanchit B', 19, 'M', 'A1', 12, 'Confirmed', 'Student'),
                                                                                                       ('PNR001', 'Amit S', 20, 'M', 'A1', 13, 'Confirmed', 'General'),
                                                                                                       ('PNR002', 'Rahul K', 21, 'M', 'C4', 45, 'Confirmed', 'General');

-- Meal Orders
INSERT INTO ORDERS (passenger_id, meal_id, quantity) VALUES
                                                         (1, 1, 1),
                                                         (3, 2, 1);

-- Payment Log
INSERT INTO PAYMENT (payment_id, payment_mode, payment_status, amount, pnr_no, user_id) VALUES
    ('PAY_991', 'Credit Card', 'Success', 4500.00, 'PNR001', 'sanchit_b');

-- ======================================================================
-- 4. VERIFICATION QUERIES
-- ======================================================================
SELECT 'Checking Train Status updates after bookings...' AS '';
SELECT * FROM TRAIN_STATUS;

SELECT 'Checking Ticket details with Stations...' AS '';
SELECT pnr_no, train_no, source_station, dest_station, status FROM TICKET;

